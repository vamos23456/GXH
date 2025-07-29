import React from 'react';
import { Alert, Button, Space } from 'antd';
import { ReloadOutlined, WarningOutlined } from '@ant-design/icons';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError(error) {
        // 更新 state 使下一次渲染能够显示降级后的 UI
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        // 你同样可以将错误日志上报给服务器
        console.error('Cesium Error Boundary caught an error:', error, errorInfo);
        this.setState({
            error: error,
            errorInfo: errorInfo
        });
    }

    handleReset = () => {
        this.setState({ hasError: false, error: null, errorInfo: null });
        // 强制刷新页面以重新初始化Cesium
        window.location.reload();
    }

    render() {
        if (this.state.hasError) {
            // 你可以自定义降级后的 UI 并渲染
            return (
                <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: '100%',
                    padding: '20px'
                }}>
                    <Alert
                        message="Cesium地图渲染出错"
                        description={
                            <div>
                                <p>地图组件遇到了一个错误，这可能是由于：</p>
                                <ul style={{ textAlign: 'left', marginTop: '10px' }}>
                                    <li>WebGL上下文丢失</li>
                                    <li>显卡驱动问题</li>
                                    <li>浏览器内存不足</li>
                                    <li>Cesium对象生命周期问题</li>
                                </ul>
                                <p style={{ marginTop: '10px' }}>
                                    <strong>错误详情:</strong> {this.state.error && this.state.error.toString()}
                                </p>
                                {process.env.NODE_ENV === 'development' && (
                                    <details style={{ marginTop: '10px', whiteSpace: 'pre-wrap' }}>
                                        <summary>详细错误信息（开发模式）</summary>
                                        {this.state.error && this.state.error.stack}
                                        <br />
                                        {this.state.errorInfo.componentStack}
                                    </details>
                                )}
                            </div>
                        }
                        type="error"
                        showIcon
                        icon={<WarningOutlined />}
                        style={{ maxWidth: '600px', textAlign: 'center' }}
                        action={
                            <Space direction="vertical" style={{ marginTop: '16px' }}>
                                <Button 
                                    type="primary" 
                                    icon={<ReloadOutlined />} 
                                    onClick={this.handleReset}
                                >
                                    重新加载地图
                                </Button>
                                <Button 
                                    onClick={() => this.setState({ hasError: false })}
                                >
                                    尝试恢复
                                </Button>
                            </Space>
                        }
                    />
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary; 