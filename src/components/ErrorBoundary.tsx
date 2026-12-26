import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi hiển thị.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Unhandled UI error:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Không thể tải dữ liệu vào lúc này. Vui lòng thử tải lại trang.';
      if (this.state.message.includes('permission') || this.state.message.includes('insufficient')) {
        friendly = 'Bạn chưa có quyền truy cập nội dung này.';
      }
      return (
        <div className="min-h-screen bg-[#F8F9ED] flex items-center justify-center px-6 py-16">
          <div className="max-w-md w-full glass-surface rounded-3xl p-8 text-center">
            <h1 className="text-2xl font-semibold text-[#39732D] mb-3">
              Đã xảy ra gián đoạn
            </h1>
            <p className="text-sm text-[#73786B] leading-relaxed mb-6">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-spring px-5 py-2.5 rounded-2xl text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
