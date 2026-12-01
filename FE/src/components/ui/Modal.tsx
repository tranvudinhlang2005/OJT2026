import { useEffect, type ReactNode } from 'react';
import { AlertCircle, X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';
  disableClose?: boolean;
  headerClassName?: string;
  bodyClassName?: string;
}

const maxWidthClassMap = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
};

export function formInputClassName(hasError?: boolean, extra = ''): string {
  return `w-full rounded-lg border p-2 text-sm text-slate-800 focus:outline-none focus:ring-1 ${extra} ${
    hasError
      ? 'border-rose-400 bg-rose-50/30 text-rose-900 focus:border-rose-500 focus:ring-rose-500'
      : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500'
  }`;
}

export function FormErrorBanner({ error }: { error: string | null | undefined }) {
  if (!error) return null;
  return (
    <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
      <span>{error}</span>
    </div>
  );
}

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  icon,
  children,
  footer,
  maxWidth = 'md',
  disableClose = false,
  headerClassName = 'border-b border-slate-100 px-6 py-4',
  bodyClassName = 'flex-1 overflow-y-auto px-6 py-4',
}: ModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableClose) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, onClose, disableClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (!disableClose) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        className={`relative z-10 w-full ${maxWidthClassMap[maxWidth]} bg-white rounded-xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {(icon || title || description) && (
          <div className={`flex items-center justify-between ${headerClassName}`}>
            <div className="flex items-center gap-3">
              {icon}
              <div>
                {typeof title === 'string' ? (
                  <h3 className="text-lg font-semibold text-slate-800">{title}</h3>
                ) : (
                  title
                )}
                {description && (
                  <div className="mt-0.5 text-xs text-slate-500">{description}</div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={disableClose}
              className="text-slate-400 hover:text-slate-600 transition-colors p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        <div
          className={`${bodyClassName.includes('overflow-') ? '' : 'flex-1 overflow-y-auto '} ${bodyClassName}`.trim()}
        >
          {children}
        </div>

        {footer && (
          <div className="border-t border-slate-100 bg-slate-50/50 px-6 py-4 flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
