"""Corvo NFS-e integration for the existing reviewed AcquaPlanet batches."""

from typing import Any, Dict, Optional
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Header, HTTPException
from supabase import create_client

from app.core.config import settings

router = APIRouter(prefix="/nfse/corvo", tags=["Integração Corvo NFS-e"])

IN_FLIGHT_STATUSES = {"queued", "processing", "cancelling"}
UNCERTAIN_STATUSES = {"retry_pending", "reconciliation_required", "manual_review"}


def _user_supabase(authorization: Optional[str]):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Sessão Supabase necessária.")
    if not settings.SUPABASE_URL or not settings.SUPABASE_KEY:
        raise HTTPException(status_code=503, detail="Supabase não configurado no backend.")

    token = authorization.split(" ", 1)[1].strip()
    try:
        client = create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY)
        user_response = client.auth.get_user(token)
        user = user_response.user
        if not user:
            raise HTTPException(status_code=401, detail="Sessão Supabase inválida.")
        # Use o JWT do administrador para que as políticas RLS existentes continuem valendo.
        client.postgrest.auth(token)
        profile_result = (
            client.table("profiles")
            .select("role")
            .eq("id", str(user.id))
            .limit(1)
            .execute()
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Não foi possível validar a sessão Supabase.") from exc

    profiles = profile_result.data or []
    if not profiles or profiles[0].get("role") != "admin":
        raise HTTPException(status_code=403, detail="A integração fiscal é exclusiva de administradores.")
    return client


def _corvo_headers(idempotency_key: Optional[str] = None) -> Dict[str, str]:
    if not settings.CORVO_API_KEY:
        raise HTTPException(status_code=503, detail="Configure CORVO_API_KEY no backend.")
    headers = {"X-API-Key": settings.CORVO_API_KEY, "Content-Type": "application/json"}
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key[:200]
    return headers


def _corvo_url(path: str) -> str:
    return f"{settings.CORVO_BASE_URL.rstrip('/')}/v1/{path.lstrip('/')}"


def _validate_environment(config: Dict[str, Any]) -> None:
    if not settings.CORVO_API_KEY:
        raise HTTPException(status_code=503, detail="Configure CORVO_API_KEY no backend.")
    key_is_live = settings.CORVO_API_KEY.startswith("corvo_live_")
    key_is_test = settings.CORVO_API_KEY.startswith("corvo_test_")
    if not key_is_live and not key_is_test:
        raise HTTPException(status_code=503, detail="CORVO_API_KEY precisa começar com corvo_test_ ou corvo_live_.")
    if config.get("environment", "homologation") == "production" and not key_is_live:
        raise HTTPException(status_code=409, detail="Ambiente de produção exige CORVO_API_KEY corvo_live_.")
    if config.get("environment", "homologation") != "production" and not key_is_test:
        raise HTTPException(status_code=409, detail="Ambiente de homologação exige CORVO_API_KEY corvo_test_.")


def _request_error(response: httpx.Response) -> str:
    try:
        payload = response.json()
        return str(payload.get("message") or payload.get("detail") or payload.get("code") or response.text)
    except Exception:
        return response.text or f"Erro Corvo HTTP {response.status_code}"


def _map_invoice(invoice: Dict[str, Any]) -> Dict[str, Any]:
    status = invoice.get("status")
    if status == "authorized":
        item_status = "issued"
    elif status in IN_FLIGHT_STATUSES:
        item_status = "processing"
    elif status in UNCERTAIN_STATUSES:
        item_status = "to_confirm"
    elif status == "cancelled":
        item_status = "cancelled"
    elif status in {"rejected", "failed"}:
        item_status = "rejected"
    else:
        item_status = "to_confirm"

    error_message = invoice.get("lastErrorMessage")
    if not error_message and status in UNCERTAIN_STATUSES:
        error_message = f"Status Corvo pendente de revisão: {status}."
    update = {
        "corvo_invoice_id": invoice.get("id"),
        "corvo_status": status,
        "status": item_status,
        "nfse_number": str(invoice["nfseNumber"]) if invoice.get("nfseNumber") is not None else None,
        "nfse_key": invoice.get("accessKey"),
        "error_message": error_message,
        "transmitted_at": invoice.get("authorizedAt") or invoice.get("updatedAt"),
        "api_response": invoice,
        "updated_at": invoice.get("updatedAt"),
    }
    if invoice.get("dpsId"):
        update["dps_id"] = invoice["dpsId"]
    if invoice.get("dpsNumber") is not None:
        update["dps_number"] = invoice["dpsNumber"]
    if invoice.get("dpsSeries") is not None:
        update["dps_series"] = invoice["dpsSeries"]
    return update


def _refresh_batch_status(client, batch_id: str) -> Dict[str, int]:
    result = client.table("nfse_items").select("status").eq("batch_id", batch_id).execute()
    statuses = [row.get("status") for row in result.data or []]
    issued = statuses.count("issued")
    rejected = statuses.count("rejected")
    to_confirm = statuses.count("to_confirm")
    processing = sum(status in {"approved", "processing"} for status in statuses)
    cancelled = statuses.count("cancelled")
    pending = processing

    if statuses and issued + rejected + cancelled == len(statuses):
        batch_status = "completed" if rejected == 0 and cancelled == 0 else "error"
    elif pending or to_confirm:
        batch_status = "processing"
    elif rejected:
        batch_status = "error"
    else:
        batch_status = "processing"

    client.table("nfse_batches").update({"status": batch_status}).eq("id", batch_id).execute()
    return {"total": len(statuses), "issued": issued, "rejected": rejected, "cancelled": cancelled, "processing": processing, "to_confirm": to_confirm}


def _invoice_payload(item: Dict[str, Any], config: Dict[str, Any], competence: str) -> Dict[str, Any]:
    cpf = "".join(ch for ch in str(item.get("student_cpf") or "") if ch.isdigit())
    if len(cpf) != 11:
        raise ValueError("CPF do aluno ausente ou inválido para emissão.")

    service_code = "".join(ch for ch in str(item.get("ctribnac") or config.get("default_ctribnac") or "") if ch.isdigit())
    if len(service_code) != 6:
        raise ValueError("Código nacional do serviço deve conter 6 dígitos.")

    body = {
        "type": "nfse",
        "companyTaxId": "".join(ch for ch in str(config.get("cnpj") or "") if ch.isdigit()),
        "customer": {"name": item["student_name"], "taxId": cpf},
        "service": {
            "code": service_code,
            "municipalityCode": str(config.get("ibge_city_code") or ""),
            "description": item.get("service_description") or config.get("default_service_desc") or "",
        },
        "amount": float(item["amount"]),
        "competenceDate": f"{competence}-01",
        "externalId": f"acquaplanet-{item['id']}",
        "idempotencyKey": str(item.get("idempotency_key") or item["id"])[:255],
    }
    return body


def _issue_batch_items(client, items, config: Dict[str, Any], competence: str) -> None:
    valid_items = []
    invoices = []
    for item in items:
        try:
            invoices.append(_invoice_payload(item, config, competence))
            valid_items.append(item)
        except ValueError as exc:
            client.table("nfse_items").update({"status": "rejected", "error_message": str(exc)}).eq("id", item["id"]).execute()
    if not valid_items:
        return

    try:
        response = httpx.post(
            _corvo_url("invoices/batches"),
            json={"invoices": invoices},
            headers=_corvo_headers(),
            timeout=60,
        )
    except httpx.HTTPError as exc:
        for item in valid_items:
            client.table("nfse_items").update({"status": "to_confirm", "error_message": f"Falha de comunicação com Corvo; repetição protegida por idempotência: {exc}"}).eq("id", item["id"]).execute()
        return

    if response.status_code not in (200, 202):
        error_message = _request_error(response)
        try:
            api_response = response.json()
        except Exception:
            api_response = {"body": response.text}
        for item in valid_items:
            client.table("nfse_items").update({"status": "to_confirm", "corvo_status": f"http_{response.status_code}", "error_message": error_message, "api_response": api_response}).eq("id", item["id"]).execute()
        return

    try:
        results = (response.json().get("data") or {}).get("results") or []
    except Exception:
        results = []

    for index, item in enumerate(valid_items):
        result = results[index] if index < len(results) else {}
        invoice = result.get("invoice") or {}
        if result.get("status") == "accepted" and invoice.get("id"):
            update = _map_invoice(invoice)
            update["transmitted_at"] = update.get("transmitted_at") or datetime.now(timezone.utc).isoformat()
        elif result.get("status") == "rejected":
            error = result.get("error") or {}
            update = {
                "status": "rejected",
                "corvo_status": error.get("code") or "rejected",
                "error_message": error.get("message") or "Corvo rejeitou os dados fiscais desta nota.",
                "api_response": result,
            }
        else:
            update = {"status": "to_confirm", "error_message": "Corvo não retornou um resultado para este item.", "api_response": result}
        client.table("nfse_items").update(update).eq("id", item["id"]).execute()


@router.post("/batches/{batch_id}/transmit")
def transmit_batch(batch_id: str, authorization: Optional[str] = Header(default=None)):
    client = _user_supabase(authorization)
    if not settings.CORVO_API_KEY:
        raise HTTPException(status_code=503, detail="Configure CORVO_API_KEY no backend.")

    config_result = client.table("nfse_company_config").select("*").limit(1).execute()
    if not config_result.data:
        raise HTTPException(status_code=409, detail="Configure os dados fiscais da empresa antes de transmitir.")
    config = config_result.data[0]
    _validate_environment(config)

    batch_result = client.table("nfse_batches").select("*").eq("id", batch_id).limit(1).execute()
    if not batch_result.data:
        raise HTTPException(status_code=404, detail="Lote não encontrado.")
    batch = batch_result.data[0]
    if batch.get("status") not in {"approved", "processing", "error"}:
        raise HTTPException(status_code=409, detail="A transmissão só pode começar após a aprovação do lote.")

    items_result = client.table("nfse_items").select("*").eq("batch_id", batch_id).order("dps_number").execute()
    items = items_result.data or []
    if not items:
        raise HTTPException(status_code=409, detail="O lote não contém itens para emitir.")

    # Nunca reenvia uma nota já aceita pelo Corvo; itens ambíguos usam a mesma idempotency key.
    client.table("nfse_batches").update({"status": "processing"}).eq("id", batch_id).execute()
    pending_items = [
        item for item in items
        if not item.get("corvo_invoice_id")
        and item.get("status") in {"approved", "to_confirm", "processing"}
    ]
    # Corvo aceita até 50 NFS-e em um pedido e aplica idempotência individual por item.
    for offset in range(0, len(pending_items), 50):
        _issue_batch_items(client, pending_items[offset : offset + 50], config, batch["competence"])

    summary = _refresh_batch_status(client, batch_id)
    refreshed = client.table("nfse_batches").select("*").eq("id", batch_id).limit(1).execute()
    final_batch = refreshed.data[0] if refreshed.data else batch
    return {
        "batch": final_batch,
        "summary": summary,
        "message": f"Lote enviado ao Corvo: {summary['issued']} autorizadas, {summary['processing']} processando, {summary['rejected']} rejeitadas, {summary['to_confirm']} aguardando confirmação.",
    }


@router.post("/items/{item_id}/reconcile")
def reconcile_item(item_id: str, authorization: Optional[str] = Header(default=None)):
    client = _user_supabase(authorization)
    item_result = client.table("nfse_items").select("*").eq("id", item_id).limit(1).execute()
    if not item_result.data:
        raise HTTPException(status_code=404, detail="Item não encontrado.")
    item = item_result.data[0]
    config_result = client.table("nfse_company_config").select("*").limit(1).execute()
    if not config_result.data:
        raise HTTPException(status_code=409, detail="Configure os dados fiscais da empresa antes de consultar notas.")
    config = config_result.data[0]
    _validate_environment(config)
    if not item.get("corvo_invoice_id"):
        if item.get("status") not in {"approved", "to_confirm", "processing"}:
            raise HTTPException(status_code=409, detail="Este item não está disponível para transmissão ou repetição.")
        batch_result = client.table("nfse_batches").select("competence").eq("id", item["batch_id"]).limit(1).execute()
        if not batch_result.data:
            raise HTTPException(status_code=409, detail="Não foi possível recuperar os dados do lote.")
        _issue_batch_items(client, [item], config, batch_result.data[0]["competence"])
        _refresh_batch_status(client, item["batch_id"])
        refreshed = client.table("nfse_items").select("*").eq("id", item_id).limit(1).execute()
        return {"item": refreshed.data[0], "message": "Repetição idempotente enviada ao Corvo."}

    try:
        response = httpx.get(
            _corvo_url(f"invoices/{item['corvo_invoice_id']}"),
            headers=_corvo_headers(),
            timeout=20,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Falha ao consultar o Corvo: {exc}") from exc
    if response.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Corvo respondeu HTTP {response.status_code}: {_request_error(response)}")
    invoice = response.json().get("data") or {}
    update = _map_invoice(invoice)
    client.table("nfse_items").update(update).eq("id", item_id).execute()
    _refresh_batch_status(client, item["batch_id"])
    refreshed = client.table("nfse_items").select("*").eq("id", item_id).limit(1).execute()
    status = invoice.get("status", "desconhecido")
    return {"item": refreshed.data[0], "message": f"Status atualizado pelo Corvo: {status}."}


@router.post("/items/{item_id}/download-url")
def invoice_download_url(item_id: str, format: str, authorization: Optional[str] = Header(default=None)):
    client = _user_supabase(authorization)
    if format not in {"pdf", "xml"}:
        raise HTTPException(status_code=422, detail="Formato deve ser pdf ou xml.")
    result = client.table("nfse_items").select("corvo_invoice_id").eq("id", item_id).limit(1).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Item não encontrado.")
    invoice_id = result.data[0].get("corvo_invoice_id")
    if not invoice_id:
        raise HTTPException(status_code=409, detail="A nota ainda não foi registrada no Corvo.")
    try:
        response = httpx.post(
            _corvo_url(f"invoices/{invoice_id}/download-url"),
            json={"format": format},
            headers=_corvo_headers(),
            timeout=20,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Falha ao solicitar documento ao Corvo: {exc}") from exc
    if response.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Corvo respondeu HTTP {response.status_code}: {_request_error(response)}")
    data = response.json().get("data") or {}
    if not data.get("downloadUrl"):
        raise HTTPException(status_code=502, detail="Corvo não retornou o link do documento.")
    return {"url": data["downloadUrl"], "expires_at": data.get("expiresAt"), "format": format}
