import { createContext, useContext } from 'react';
import { SheetMusic, Product } from './../data/musicData';

export interface RouterContextType {
  currentPath: string;
  queryParams: Record<string, string>;
  navigate: (path: string, params?: Record<string, string>) => void;
  openMetronome: () => void;
  openTuner: () => void;
  openSheetViewer: (
    sheet: SheetMusic,
    options?: {
      pdfUrl?: string | null;
      isPaidProtected?: boolean;
      onRefreshUrl?: () => Promise<string | null | void>;
    }
  ) => void;
  openAuthModal: () => void;
  openPlansModal: () => void;
  openSocialModal: () => void;
  userPlan: 'free' | 'pro' | 'ultra';
  setUserPlan: (plan: 'free' | 'pro' | 'ultra') => void;
  cart: { product: Product; quantity: number }[];
  addToCart: (product: Product) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  openCheckout: () => void;
  toast: string | null;
  showToast: (msg: string) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  userStats: {
    xp: number;
    streakDays: number;
    practiceHours: number;
    completedLessons: number;
  };
  completeTask: (xpGain: number) => void;
}

export const VALID_APP_PATHS = [
  '/',
  '/aulas',
  '/partituras',
  '/estudio',
  '/agenda',
  '/loja',
  '/perfil',
  '/auth',
  '/login',
  '/admin',
  '/professor',
  '/aluno',
] as const;

export function normalizeAppPath(rawPath?: string | null): string {
  if (!rawPath || typeof rawPath !== 'string') return '/';
  const cleaned = rawPath.split('?')[0].split('#')[0].trim();
  const normalized = cleaned.length > 1 && cleaned.endsWith('/') ? cleaned.slice(0, -1) : cleaned;
  if (!normalized) return '/';
  if (normalized === '/comunidade' || normalized.startsWith('/comunidade/')) {
    return '/';
  }
  return (VALID_APP_PATHS as readonly string[]).includes(normalized) ? normalized : '/';
}

export const RouterContext = createContext<RouterContextType | null>(null);

export const useAppRouter = () => {
  const context = useContext(RouterContext);
  if (!context) throw new Error('useAppRouter must be used within RouterProvider');
  return context;
};
