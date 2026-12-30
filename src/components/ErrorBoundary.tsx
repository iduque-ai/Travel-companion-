import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  friendlyMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, friendlyMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendlyMessage =
      'Se ha producido un problema inesperado al cargar los datos. Puedes recargar para continuar con tu viaje.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission') || parsed.error.toLowerCase().includes('insufficient')) {
          friendlyMessage =
            'No tienes permisos para acceder a este recurso en la nube. Inicia sesión con tu cuenta autorizada o recarga la app.';
        } else {
          friendlyMessage =
            'No se pudo completar la sincronización con la nube. Tus datos locales siguen a salvo.';
        }
      }
    } catch {
      // Standard runtime error
    }
    return { hasError: true, friendlyMessage };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, friendlyMessage: '' });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#FAFAFA] dark:bg-[#111113] text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#26262E] rounded-3xl p-6 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display font-bold text-lg text-[#18181B] dark:text-[#F4F4F5]">
                Algo ha ido mal
              </h2>
              <p className="text-sm text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                {this.state.friendlyMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recargar aplicación</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
