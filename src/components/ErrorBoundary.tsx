import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let message = 'เกิดข้อผิดพลาดระหว่างเชื่อมต่อข้อมูล กรุณาลองใหม่อีกครั้ง';
    if (error.message.includes('Quota exceeded')) {
      message = 'โควต้าการใช้งานฐานข้อมูลวันนี้เต็มแล้ว กรุณาลองใหม่ในวันถัดไป';
    } else if (error.message.includes('Missing or insufficient permissions')) {
      message = 'ไม่มีสิทธิ์เข้าถึงข้อมูลนี้ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
    }
    return { hasError: true, message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen editorial-grid flex items-center justify-center p-6 text-ink">
          <div className="max-w-md w-full bg-surface border-2 border-line shadow-brutal-blue p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-ink mb-2">
              โหลดหน้านี้ไม่สำเร็จ
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="brutal-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              โหลดหน้าใหม่
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
