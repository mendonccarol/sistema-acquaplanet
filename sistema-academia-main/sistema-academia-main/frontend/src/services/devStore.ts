import {
  UserProfile,
  Student,
  GymClass,
  HidroVacancyBlock,
  PilatesVacancySlot,
  BirthdayRecord,
  FinancialTransaction,
  AnnualPaymentRecord,
  Workout,
  CheckInRecord,
  NfseCompanyConfig,
  NfseBatch,
  NfseItem,
} from '../types';

export interface DevDataset {
  profiles: UserProfile[];
  students: Student[];
  annual_payments: AnnualPaymentRecord[];
  classes: GymClass[];
  vagas_hidro: HidroVacancyBlock[];
  vagas_pilates: PilatesVacancySlot[];
  birthdays: BirthdayRecord[];
  financial_transactions: FinancialTransaction[];
  workouts: Workout[];
  check_ins: CheckInRecord[];
  nfse_config: NfseCompanyConfig;
  nfse_batches: NfseBatch[];
  nfse_items: NfseItem[];
}

const STORAGE_KEY = 'acqua_planet_dev_dataset_v2';

let cachedDataset: DevDataset | null = null;
let loadingPromise: Promise<DevDataset> | null = null;

export async function getDevDataset(): Promise<DevDataset> {
  if (cachedDataset) return cachedDataset;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        cachedDataset = JSON.parse(saved) as DevDataset;
        return cachedDataset;
      }
    } catch {
      // ignore storage errors
    }

    const res = await fetch('/__dev/data.json');
    if (!res.ok) {
      throw new Error(
        'Não foi possível carregar /__dev/data.json. Execute: py -3 supabase/scripts/generate_dev_data.py'
      );
    }
    const parsed = (await res.json()) as DevDataset;
    cachedDataset = parsed;
    persistDevDataset();
    return parsed;
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

export function persistDevDataset(): void {
  if (!cachedDataset) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(cachedDataset));
  } catch {
    // quota exceeded -> mantém apenas em memória
  }
}

export function resetDevDataset(): void {
  cachedDataset = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
