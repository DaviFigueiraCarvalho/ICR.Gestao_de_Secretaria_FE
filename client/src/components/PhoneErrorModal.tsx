import { CircleAlert as CircleAlertIcon } from 'lucide-react';
interface Props {
  /** Quem tem o telefone com problema (ex.: "do membro", "do marido"). */
  subject?: string;
  /** Mensagem vinda de validatePhoneNumber. */
  message: string;
  onClose: () => void;
}

// Popup de telefone inválido, exibido antes de enviar o formulário ao servidor.
export default function PhoneErrorModal({ subject = '', message, onClose }: Props) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[70] p-4" role="alertdialog" aria-modal="true">
      <div className="modal-panel bg-card rounded-xl p-6 max-w-md w-full shadow-2xl">
        <div className="flex items-center gap-3 mb-3">
          <CircleAlertIcon aria-hidden className="size-5 text-destructive" />
          <h3 className="text-foreground font-semibold text-lg">
            Telefone {subject ? `${subject} ` : ''}inválido
          </h3>
        </div>
        <p className="text-foreground/80 text-sm">{message}</p>
        <p className="text-muted-foreground text-xs mt-3">
          Corrija o número e tente salvar novamente. O cadastro não foi enviado.
        </p>
        <div className="flex justify-end mt-6">
          <button
            autoFocus
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors text-sm font-medium"
          >
            Entendi, vou corrigir
          </button>
        </div>
      </div>
    </div>
  );
}
