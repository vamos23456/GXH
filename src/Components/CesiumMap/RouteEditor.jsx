/**
 * 航线编辑器组件
 * 提供地图交互功能，允许用户通过点击地图添加航路点
 */

import React, { useEffect, useRef, useState } from 'react';
import { Entity, PolylineGraphics, PointGraphics, LabelGraphics } from 'resium';
import { 
    Cartesian3, 
    Color, 
    PolylineDashMaterialProperty,
    Cartographic,
    Math as CesiumMath,
    ScreenSpaceEventType,
    defined
} from 'cesium';
import { Button, Space, Typography, Card, message } from 'antd';
import { 
    EditOutlined, 
    SaveOutlined, 
    UndoOutlined, 
    ClearOutlined,
    EnvironmentOutlined 
} from '@ant-design/icons';

const { Text } = Typography;

export default function RouteEditor({ 
    viewerRef, 
    isEditing, 
    onEditingChange, 
    onWaypointsChange,
    initialWaypoints = []
}) {
    const [waypoints, setWaypoints] = useState(initialWaypoints);
    const [isMapClickEnabled, setIsMapClickEnabled] = useState(false);
    const clickHandlerRef = useRef(null);

    // 当初始航路点改变时更新状态
    useEffect(() => {
        setWaypoints(initialWaypoints);
    }, [initialWaypoints]);

    // 设置地图点击事件监听
    useEffect(() => {
        if (!viewerRef?.current?.cesiumElement || !isMapClickEnabled) {
            return;
        }

        const viewer = viewerRef.current.cesiumElement;
        
        // 移除之前的事件监听器
        if (clickHandlerRef.current) {
            viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(
                ScreenSpaceEventType.LEFT_CLICK
            );
        }

        // 添加新的点击事件监听器
        clickHandlerRef.current = viewer.cesiumWidget.screenSpaceEventHandler.setInputAction(
            (event) => {
                const pickedPosition = viewer.camera.pickEllipsoid(
                    event.position, 
                    viewer.scene.globe.ellipsoid
                );
                
                if (defined(pickedPosition)) {
                    const cartographic = Cartographic.fromCartesian(pickedPosition);
                    const longitude = CesiumMath.toDegrees(cartographic.longitude);
                    const latitude = CesiumMath.toDegrees(cartographic.latitude);
                    
                    addWaypointFromMap(longitude, latitude);
                }
            },
            ScreenSpaceEventType.LEFT_CLICK
        );

        // 清理函数
        return () => {
            if (clickHandlerRef.current && viewer?.cesiumWidget?.screenSpaceEventHandler) {
                viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(
                    ScreenSpaceEventType.LEFT_CLICK
                );
                clickHandlerRef.current = null;
            }
        };
    }, [isMapClickEnabled, viewerRef]);

    // 从地图点击添加航路点
    const addWaypointFromMap = (longitude, latitude) => {
        const newWaypoint = {
            id: Date.now(),
            name: `航路点${waypoints.length + 1}`,
            Lon: longitude,
            Lat: latitude,
            Alt: waypoints.length === 0 ? 0 : 10000 // 起飞点高度为0，其他点默认10000米
        };

        const updatedWaypoints = [...waypoints, newWaypoint];
        setWaypoints(updatedWaypoints);
        onWaypointsChange?.(updatedWaypoints);
        
        message.success(`已添加航路点: ${newWaypoint.name} (${longitude.toFixed(6)}, ${latitude.toFixed(6)})`);
    };

    // 开始编辑模式
    const startEditing = () => {
        setIsMapClickEnabled(true);
        onEditingChange?.(true);
        message.info('点击地图添加航路点，右键结束编辑');
    };

    // 结束编辑模式
    const stopEditing = () => {
        setIsMapClickEnabled(false);
        onEditingChange?.(false);
        message.success('编辑模式已关闭');
    };

    // 撤销最后一个航路点
    const undoLastWaypoint = () => {
        if (waypoints.length > 0) {
            const updatedWaypoints = waypoints.slice(0, -1);
            setWaypoints(updatedWaypoints);
            onWaypointsChange?.(updatedWaypoints);
            message.success('已撤销最后一个航路点');
        }
    };

    // 清除所有航路点
    const clearAllWaypoints = () => {
        setWaypoints([]);
        onWaypointsChange?.([]);
        message.success('已清除所有航路点');
    };

    // 生成航路点的Cesium位置
    const generateWaypointPositions = () => {
        return waypoints.map(wp => 
            Cartesian3.fromDegrees(wp.Lon, wp.Lat, wp.Alt)
        );
    };

    // 生成连接线的位置
    const generatePolylinePositions = () => {
        if (waypoints.length < 2) return [];
        return waypoints.map(wp => 
            Cartesian3.fromDegrees(wp.Lon, wp.Lat, wp.Alt)
        );
    };

    return (
        <>
            {/* 编辑控制面板 */}
            {isEditing && (
                <div style={{
                    position: 'absolute',
                    top: '10px',
                    right: '10px',
                    zIndex: 1000
                }}>
                    <Card size="small" style={{ width: '250px' }}>
                        <Space direction="vertical" style={{ width: '100%' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text strong>
                                    <EnvironmentOutlined /> 航线编辑
                                </Text>
                                <Text type="secondary">
                                    {waypoints.length} 个航路点
                                </Text>
                            </div>
                            
                            <Space wrap style={{ width: '100%' }}>
                                {!isMapClickEnabled ? (
                                    <Button
                                        type="primary"
                                        size="small"
                                        icon={<EditOutlined />}
                                        onClick={startEditing}
                                    >
                                        开始编辑
                                    </Button>
                                ) : (
                                    <Button
                                        type="default"
                                        size="small"
                                        icon={<SaveOutlined />}
                                        onClick={stopEditing}
                                    >
                                        完成编辑
                                    </Button>
                                )}
                                
                                <Button
                                    size="small"
                                    icon={<UndoOutlined />}
                                    onClick={undoLastWaypoint}
                                    disabled={waypoints.length === 0}
                                >
                                    撤销
                                </Button>
                                
                                <Button
                                    size="small"
                                    danger
                                    icon={<ClearOutlined />}
                                    onClick={clearAllWaypoints}
                                    disabled={waypoints.length === 0}
                                >
                                    清除
                                </Button>
                            </Space>
                            
                            {isMapClickEnabled && (
                                <Text type="secondary" style={{ fontSize: '12px' }}>
                                    💡 点击地图添加航路点
                                </Text>
                            )}
                        </Space>
                    </Card>
                </div>
            )}

            {/* 渲染航路点 */}
            {waypoints.map((waypoint, index) => (
                <Entity
                    key={waypoint.id}
                    position={Cartesian3.fromDegrees(waypoint.Lon, waypoint.Lat, waypoint.Alt)}
                >
                    <PointGraphics
                        pixelSize={index === 0 ? 15 : 10}
                        color={index === 0 ? Color.GREEN : Color.YELLOW}
                        outlineColor={Color.BLACK}
                        outlineWidth={2}
                        heightReference={1} // CLAMP_TO_GROUND
                    />
                    <LabelGraphics
                        text={waypoint.name}
                        font="12pt sans-serif"
                        fillColor={Color.WHITE}
                        outlineColor={Color.BLACK}
                        outlineWidth={2}
                        style={0} // FILL_AND_OUTLINE
                        pixelOffset={new Cartesian3(0, -40, 0)}
                        showBackground={true}
                        backgroundColor={Color.BLACK.withAlpha(0.7)}
                        backgroundPadding={new Cartesian3(8, 4, 8)}
                    />
                </Entity>
            ))}

            {/* 渲染航线 */}
            {waypoints.length >= 2 && (
                <Entity>
                    <PolylineGraphics
                        positions={generatePolylinePositions()}
                        width={3}
                        material={isEditing 
                            ? new PolylineDashMaterialProperty({
                                color: Color.CYAN,
                                dashLength: 20.0
                            })
                            : Color.CYAN
                        }
                        clampToGround={false}
                        followSurface={false}
                    />
                </Entity>
            )}

            {/* 预览连接线（从最后一个点到鼠标位置） */}
            {isMapClickEnabled && waypoints.length > 0 && (
                <Entity>
                    <PolylineGraphics
                        positions={[
                            Cartesian3.fromDegrees(
                                waypoints[waypoints.length - 1].Lon,
                                waypoints[waypoints.length - 1].Lat,
                                waypoints[waypoints.length - 1].Alt
                            )
                        ]}
                        width={2}
                        material={new PolylineDashMaterialProperty({
                            color: Color.YELLOW.withAlpha(0.7),
                            dashLength: 10.0
                        })}
                        clampToGround={false}
                    />
                </Entity>
            )}
        </>
    );
}
