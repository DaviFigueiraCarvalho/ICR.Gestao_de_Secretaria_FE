import { useEffect, useState } from 'react';
import { RefreshCw as RefreshCwIcon } from 'lucide-react';
import { useICRAuth } from '../contexts/ICRAuthContext';
import { useLocation } from 'wouter';
import { toast } from 'sonner';
import RequestAccessForm from '../components/RequestAccessForm';
import icrLogo from '../assets/icr-logo.svg';

const ICR_LOGO = icrLogo;

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot' | 'request'>('login');
  const { login, isAuthenticated, isLoading: authLoading } = useICRAuth();
  const [, navigate] = useLocation();

  // Se já está autenticado, vai para home; evita loop de login
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate('/');
    }
  }, [authLoading, isAuthenticated, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      toast.error('Preencha todos os campos');
      return;
    }
    setIsLoading(true);
    try {
      await login(username, password, rememberMe);
      toast.success('Login realizado com sucesso!');
      // Navegação controlada pelo useEffect quando isAuthenticated se torna true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao fazer login');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      toast.error('Informe seu usuário');
      return;
    }
    const message = encodeURIComponent(`Olá! Esqueci minha senha do Sistema de Gestão da ICR. Meu usuário é: ${username.trim()}`);
    window.open(`https://wa.me/5521964297572?text=${message}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <img src={ICR_LOGO} alt="ICR Logo" className="w-32 h-32 object-contain mb-4" />
          <p className="text-muted-foreground text-xs text-center mt-1">
            FEDERAÇÃO<br />IGREJA CRISTÃ REFORMADA AVIVALISTA DO BRASIL
          </p>
        </div>

        {/* Login form */}
        <div className="bg-card rounded-2xl p-8">
          <h2 className="text-foreground text-xl font-semibold mb-6 text-center">
            Sistema de Gestão de Secretaria
          </h2>

          {mode === 'request' ? (
            <RequestAccessForm onBack={() => setMode('login')} />
          ) : mode === 'forgot' ? (
            <form onSubmit={handleForgot} className="space-y-4">
              <p className="text-muted-foreground text-sm text-center">
                Informe seu usuário e envie a mensagem pelo WhatsApp para redefinir a senha.
              </p>
              <div>
                <label htmlFor="forgot-user" className="text-foreground/80 text-sm block mb-1">
                  Usuário
                </label>
                <input
                  id="forgot-user"
                  type="text"
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Digite seu usuário"
                  className="w-full bg-background border border-input rounded-lg px-4 py-3 text-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 transition-colors"
                />
              </div>
              <button
                type="submit"
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg transition-colors"
              >
                Enviar pelo WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="block mx-auto text-sm text-muted-foreground hover:text-foreground hover:underline"
              >
                Voltar ao login
              </button>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-foreground/80 text-sm block mb-1">
                Usuário
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Digite seu usuário"
                className="w-full bg-background border border-input rounded-lg px-4 py-3 text-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 transition-colors"
                disabled={isLoading}
              />
            </div>

            <div>
              <label className="text-foreground/80 text-sm block mb-1">
                Senha
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                className="w-full bg-background border border-input rounded-lg px-4 py-3 text-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 transition-colors"
                disabled={isLoading}
              />
            </div>

            <label className="flex items-center gap-2 text-foreground/80 text-sm cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={isLoading}
                className="accent-primary w-4 h-4"
              />
              Lembre de mim
            </label>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <RefreshCwIcon aria-hidden className="size-[18px] animate-spin" />
                  Entrando...
                </span>
              ) : (
                'Entrar'
              )}
            </button>
            <button
              type="button"
              onClick={() => setMode('forgot')}
              disabled={isLoading}
              className="block mx-auto text-sm text-muted-foreground hover:text-foreground hover:underline"
            >
              Esqueci minha senha
            </button>
            <button
              type="button"
              onClick={() => setMode('request')}
              disabled={isLoading}
              className="block mx-auto text-sm text-muted-foreground hover:text-foreground hover:underline"
            >
              Requisitar cadastro
            </button>
          </form>
          )}
        </div>

        <p className="text-muted-foreground text-xs text-center mt-6">
          © 2025 ICR - Sistema de Gestão de Secretaria
        </p>
      </div>
    </div>
  );
}
