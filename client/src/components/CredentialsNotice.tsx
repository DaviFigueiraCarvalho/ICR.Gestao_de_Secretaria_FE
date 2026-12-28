export interface Credentials {
  username: string;
  password: string;
  name: string;
  phone?: string | null;
}

/** Usuário e senha recém-criados, mostrados uma única vez, com envio para o WhatsApp do cadastro. */
export default function CredentialsNotice({ credentials, onClose }: { credentials: Credentials; onClose: () => void }) {
  const { name, username, password, phone } = credentials;
  const send = () => {
    const message = `${name}, seu cadastro no Sistema de Gestão de Secretaria foi aprovado.\n\nUsuário:\n${username}\nSenha:\n${password}\n\nAcesse em: https://app.icravivalista.com.br/login`;
    window.open(`https://wa.me/${(phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div role="status" className="rounded-lg border border-primary p-3 text-sm space-y-2">
      <p className="text-foreground">
        {name} aprovado. Usuário <b>{username}</b>, senha <b>{password}</b>. A senha não será mostrada de novo.
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={send} className="rounded-lg bg-primary px-3 py-1.5 text-primary-foreground">
          Enviar pelo WhatsApp
        </button>
        <button type="button" onClick={onClose} className="rounded-lg border border-input px-3 py-1.5 text-muted-foreground">
          Fechar
        </button>
      </div>
    </div>
  );
}
