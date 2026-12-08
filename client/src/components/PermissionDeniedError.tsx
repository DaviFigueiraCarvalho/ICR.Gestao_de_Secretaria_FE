interface PermissionDeniedErrorProps {
  message?: string;
  compact?: boolean;
}

import { Lock } from 'lucide-react';

export default function PermissionDeniedError({
  message = "Você não tem permissão para acessar este conteúdo",
  compact = false,
}: PermissionDeniedErrorProps) {
  if (compact) {
    return (
      <div role="alert" className="flex items-center justify-center py-10 px-6">
        <div className="flex flex-col items-center gap-2 text-center max-w-sm">
          <Lock aria-hidden className="size-7 text-muted-foreground" />
          <p className="font-semibold text-foreground">Acesso restrito</p>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
      </div>
    );
  }

  return (
    <div role="alert" className="flex items-center justify-center min-h-[400px] px-6">
      <div className="flex flex-col items-center gap-3 text-center max-w-md">
        <Lock aria-hidden className="size-9 text-muted-foreground" />
        <h2 className="text-lg font-semibold text-foreground">Acesso restrito</h2>
        <p className="text-sm text-muted-foreground">{message}</p>
        <p className="text-sm text-muted-foreground">
          Se você acredita que deveria ter acesso, fale com um administrador da sua federação.
        </p>
      </div>
    </div>
  );
}
