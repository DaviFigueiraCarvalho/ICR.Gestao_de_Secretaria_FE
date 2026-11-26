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
      <div className="bg-[#2b2b2b] rounded-xl p-6 max-w-md w-full shadow-2xl">
        <div className="flex items-center gap-3 mb-3">
          <span className="material-icons text-red-400">error_outline</span>
          <h3 className="text-white font-['Nunito'] font-semibold text-lg">
            Telefone {subject ? `${subject} ` : ''}inválido
          </h3>
        </div>
        <p className="text-white/70 text-sm font-['Nunito']">{message}</p>
        <p className="text-white/40 text-xs font-['Nunito'] mt-3">
          Corrija o número e tente salvar novamente. O cadastro não foi enviado.
        </p>
        <div className="flex justify-end mt-6">
          <button
            autoFocus
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#017158] hover:bg-[#01a07e] text-white transition-colors font-['Nunito'] text-sm font-medium"
          >
            Entendi, vou corrigir
          </button>
        </div>
      </div>
    </div>
  );
}
