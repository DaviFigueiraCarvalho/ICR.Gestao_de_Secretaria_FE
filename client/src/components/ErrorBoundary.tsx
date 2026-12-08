import { cn } from "@/lib/utils";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-screen p-8 bg-background">
          <div className="flex flex-col items-center w-full max-w-2xl p-8">
            <AlertTriangle
              size={48}
              className="text-destructive mb-6 flex-shrink-0"
            />

            <h2 className="text-xl font-semibold mb-2">Algo deu errado nesta tela</h2>
            <p className="text-sm text-muted-foreground mb-6 text-center max-w-md">
              Seus dados não foram perdidos. Recarregue a página para continuar; se o problema se repetir, envie os detalhes abaixo ao suporte.
            </p>

            <details className="w-full rounded-md border border-border bg-muted mb-6">
              <summary className="cursor-pointer px-4 py-2 text-sm font-medium">Detalhes técnicos</summary>
              <pre className="p-4 text-xs text-muted-foreground whitespace-break-spaces overflow-auto">
                {this.state.error?.stack}
              </pre>
            </details>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className={cn(
                "flex items-center gap-2 h-10 px-4 rounded-md font-semibold",
                "bg-primary text-primary-foreground",
                "hover:opacity-90 cursor-pointer"
              )}
            >
              <RotateCcw size={16} />
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
