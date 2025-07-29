import {Card, Space, Typography, Switch, Slider, Radio, Divider} from "antd";
import {ThunderboltOutlined} from "@ant-design/icons";
import React from "react";
import {useDispatch, useSelector} from "react-redux";
import {
    setEnableShadows,
    setEnableFog,
    setEnableLighting,
    setMaximumScreenSpaceError,
    setMaximumMemoryUsage,
    setReducedMotion,
    setUpdateFrequency,
    applyHighPerformance,
    applyBalanced,
    applyHighQuality
} from "@/store/performanceSlice";

const {Text, Title} = Typography;

export default function Performance() {
    const dispatch = useDispatch();
    const performanceConfig = useSelector(state => state.performance);

    const presetValue = getPresetValue(performanceConfig);

    function getPresetValue(config) {
        if (config.maximumScreenSpaceError === 32 && !config.enableShadows) return 'high-performance';
        if (config.maximumScreenSpaceError === 16 && !config.enableShadows) return 'balanced';
        if (config.maximumScreenSpaceError === 8 && config.enableShadows) return 'high-quality';
        return 'custom';
    }

    const handlePresetChange = (e) => {
        const value = e.target.value;
        switch(value) {
            case 'high-performance':
                dispatch(applyHighPerformance());
                break;
            case 'balanced':
                dispatch(applyBalanced());
                break;
            case 'high-quality':
                dispatch(applyHighQuality());
                break;
        }
    };

    return (
        <Card
            title={
                <Space>
                    <ThunderboltOutlined />
                    <span>性能设置</span>
                </Space>
            }
            style={{
                height: "100%",
                borderRadius: 0,
                border: 'none',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)'
            }}
            styles={{ body: { padding: '16px', height: 'calc(100% - 57px)', overflow: 'auto' } }}
        >
            <Space direction="vertical" style={{ width: "100%" }} size="middle">
                <div>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                        调整渲染性能和视觉质量的平衡
                    </Text>
                </div>

                {/* 预设配置 */}
                <div>
                    <Title level={5} style={{ fontSize: '14px', marginBottom: '8px' }}>
                        性能预设
                    </Title>
                    <Radio.Group 
                        value={presetValue} 
                        onChange={handlePresetChange}
                        style={{ width: '100%' }}
                    >
                        <Space direction="vertical" style={{ width: '100%' }}>
                            <Radio value="high-performance">高性能模式</Radio>
                            <Radio value="balanced">平衡模式</Radio>
                            <Radio value="high-quality">高质量模式</Radio>
                            <Radio value="custom">自定义</Radio>
                        </Space>
                    </Radio.Group>
                </div>

                <Divider />

                {/* 渲染质量设置 */}
                <div>
                    <Title level={5} style={{ fontSize: '14px', marginBottom: '12px' }}>
                        渲染质量
                    </Title>
                    <Space direction="vertical" style={{ width: "100%" }} size="small">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text>阴影</Text>
                            <Switch 
                                checked={performanceConfig.enableShadows}
                                onChange={(checked) => dispatch(setEnableShadows(checked))}
                            />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text>雾效</Text>
                            <Switch 
                                checked={performanceConfig.enableFog}
                                onChange={(checked) => dispatch(setEnableFog(checked))}
                            />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text>光照</Text>
                            <Switch 
                                checked={performanceConfig.enableLighting}
                                onChange={(checked) => dispatch(setEnableLighting(checked))}
                            />
                        </div>
                    </Space>
                </div>

                <Divider />

                {/* 性能优化设置 */}
                <div>
                    <Title level={5} style={{ fontSize: '14px', marginBottom: '12px' }}>
                        性能优化
                    </Title>
                    <Space direction="vertical" style={{ width: "100%" }} size="middle">
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                <Text>渲染精度</Text>
                                <Text type="secondary">{performanceConfig.maximumScreenSpaceError}</Text>
                            </div>
                            <Slider
                                min={4}
                                max={64}
                                value={performanceConfig.maximumScreenSpaceError}
                                onChange={(value) => dispatch(setMaximumScreenSpaceError(value))}
                                marks={{
                                    4: '高',
                                    16: '中',
                                    64: '低'
                                }}
                            />
                        </div>

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                <Text>内存限制</Text>
                                <Text type="secondary">{performanceConfig.maximumMemoryUsage} MB</Text>
                            </div>
                            <Slider
                                min={128}
                                max={2048}
                                step={128}
                                value={performanceConfig.maximumMemoryUsage}
                                onChange={(value) => dispatch(setMaximumMemoryUsage(value))}
                                marks={{
                                    128: '128',
                                    1024: '1G',
                                    2048: '2G'
                                }}
                            />
                        </div>

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                <Text>更新频率</Text>
                                <Text type="secondary">每{performanceConfig.updateFrequency}帧</Text>
                            </div>
                            <Slider
                                min={1}
                                max={20}
                                value={performanceConfig.updateFrequency}
                                onChange={(value) => dispatch(setUpdateFrequency(value))}
                                marks={{
                                    1: '最高',
                                    10: '中',
                                    20: '最低'
                                }}
                            />
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text>减少动画效果</Text>
                            <Switch 
                                checked={performanceConfig.reducedMotion}
                                onChange={(checked) => dispatch(setReducedMotion(checked))}
                            />
                        </div>
                    </Space>
                </div>
            </Space>
        </Card>
    );
} 