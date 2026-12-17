import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Modal } from '../ui/Modal';
import {
  ChevronDownIcon as ChevronDown,
  LogOutIcon as LogOut,
  ShieldCheckIcon as ShieldCheck,
  MailIcon as Mail,
  Edit3Icon as Edit3,
  Trash2Icon as Trash2,
  PlusIcon as Plus,
  AlertCircleIcon as AlertCircle,
} from '../icons/src';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function getInitials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'AP'
  );
}

export const UserSwitcher: React.FC = () => {
  const { currentUser, signOut, updateCurrentUserProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!currentUser) return null;

  const initials = getInitials(currentUser.name);
  const shortName = currentUser.name.split(' ').slice(0, 2).join(' ');

  const openEditModal = () => {
    setOpen(false);
    setNameInput(currentUser.name);
    setSelectedFile(null);
    setPreviewUrl(currentUser.avatar_url || null);
    setRemovePhoto(false);
    setErrorMsg(null);
    setEditOpen(true);
  };

  const closeEditModal = () => {
    if (saving) return;
    setEditOpen(false);
    setSelectedFile(null);
    setErrorMsg(null);
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setErrorMsg('Formato inválido. Escolha uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setErrorMsg('A imagem ultrapassa 10 MB. Escolha um arquivo menor.');
      return;
    }

    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }

    setErrorMsg(null);
    setSelectedFile(file);
    setRemovePhoto(false);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemovePhoto = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setRemovePhoto(true);
    setErrorMsg(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Informe um nome com pelo menos 2 caracteres.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      let nextAvatarUrl: string | null | undefined = undefined;
      if (selectedFile) {
        nextAvatarUrl = await api.uploadProfileAvatar(currentUser.id, selectedFile);
      } else if (removePhoto) {
        nextAvatarUrl = null;
      }

      await updateCurrentUserProfile({
        name: trimmed,
        ...(nextAvatarUrl !== undefined ? { avatar_url: nextAvatarUrl } : {}),
      });

      setEditOpen(false);
      setSelectedFile(null);
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível salvar o perfil.');
    } finally {
      setSaving(false);
    }
  };

  const displayedAvatar = previewUrl;
  const previewInitials = getInitials(nameInput.trim() || currentUser.name);

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setOpen(!open)}
          className={`flex items-center gap-2.5 px-2 py-1 rounded-xl transition-colors text-left cursor-pointer ${
            open ? 'bg-slate-100' : 'hover:bg-slate-100/80'
          }`}
          title="Conta autenticada"
        >
          {currentUser.avatar_url ? (
            <img
              src={currentUser.avatar_url}
              alt={currentUser.name}
              className="w-7 h-7 rounded-full object-cover ring-1 ring-slate-200"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-acqua-600 text-white text-[11px] font-bold flex items-center justify-center">
              {initials}
            </div>
          )}

          <div className="hidden sm:flex flex-col text-left leading-tight">
            <span className="text-xs font-semibold text-slate-800">{shortName}</span>
            <span className="text-[10px] font-medium text-slate-400">Administrador</span>
          </div>

          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-lg shadow-slate-900/5 border border-slate-200/80 p-1.5 z-50 animate-fade-in">
            <div className="px-3 py-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <ShieldCheck className="w-3.5 h-3.5 text-acqua-600 shrink-0" />
                <span className="truncate">{currentUser.name}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1">
                <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate">{currentUser.email}</span>
              </div>
              <div className="mt-2 inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-semibold text-slate-600">
                Acesso administrativo
              </div>
            </div>

            <button
              type="button"
              onClick={openEditModal}
              className="w-full mt-1 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:text-acqua-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Editar perfil</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                setOpen(false);
                await signOut();
              }}
              className="w-full mt-0.5 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair da conta</span>
            </button>
          </div>
        )}
      </div>

      <Modal
        isOpen={editOpen}
        onClose={closeEditModal}
        title="Editar perfil"
        subtitle="Atualize o nome e a foto exibidos no painel"
        maxWidth="md"
      >
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="relative group w-20 h-20 rounded-full shrink-0 focus:outline-none focus:ring-2 focus:ring-acqua-500 focus:ring-offset-2 cursor-pointer"
              title="Alterar foto de perfil"
            >
              {displayedAvatar ? (
                <img
                  src={displayedAvatar}
                  alt={nameInput || currentUser.name}
                  className="w-20 h-20 rounded-full object-cover ring-2 ring-slate-200"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-acqua-600 text-white text-xl font-bold flex items-center justify-center ring-2 ring-slate-200">
                  {previewInitials}
                </div>
              )}
              <span className="absolute inset-0 rounded-full bg-slate-900/45 text-white text-[11px] font-semibold flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                Trocar
              </span>
            </button>

            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{displayedAvatar ? 'Trocar foto' : 'Escolher foto'}</span>
                </button>

                {displayedAvatar && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                JPG, PNG ou WebP. A imagem é ajustada automaticamente para o avatar.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="admin-profile-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nome
              </label>
              <input
                id="admin-profile-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Nome do administrador"
                maxLength={80}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-acqua-500/30 focus:border-acqua-500 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                E-mail de acesso
              </label>
              <input
                type="email"
                value={currentUser.email}
                disabled
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500 cursor-not-allowed"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={closeEditModal}
              disabled={saving}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};
