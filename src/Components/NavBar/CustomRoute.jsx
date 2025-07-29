/**
 * 航线自定义组件
 * 允许用户创建、编辑和管理自定义飞行路线
 */

import React, { useState, useEffect } from 'react';
import {
    Card,
    Button,
    Space,
    Typography,
    Form,
    Input,
    InputNumber,
    Table,
    Modal,
    message,
    Popconfirm,
    Divider,
    Tag,
    Tooltip,
    Upload
} from 'antd';
import {
    PlusOutlined,
    DeleteOutlined,
    EditOutlined,
    SaveOutlined,
    EyeOutlined,
    UploadOutlined,
    DownloadOutlined,
    EnvironmentOutlined
} from '@ant-design/icons';
import { useDispatch, useSelector } from 'react-redux';
import { loadRouteData, setDisplayRouteList } from '@/store/flightSlice';
import { flyTo } from '@/store/cameraMovingSlice';
import {
    validateCoordinates,
    calculateRouteStats,
    exportRouteAsJSON,
    exportRouteAsCSV,
    importRouteFromJSON
} from '@/util/RouteUtils';
import {
    saveCustomRouteToFile,
    loadCustomRouteManifest,
    deleteCustomRoute,
    getCustomRoutesStats
} from '@/util/CustomRouteManager';

const { Title, Text } = Typography;

export default function CustomRoute() {
    const dispatch = useDispatch();
    
    // 状态管理
    const [customRoutes, setCustomRoutes] = useState([]);
    const [currentRoute, setCurrentRoute] = useState({
        name: '',
        description: '',
        waypoints: []
    });
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [editingWaypoint, setEditingWaypoint] = useState(null);
    const [waypointForm] = Form.useForm();
    const [routeForm] = Form.useForm();

    // 从localStorage加载自定义航线
    useEffect(() => {
        const savedRoutes = localStorage.getItem('customRoutes');
        if (savedRoutes) {
            try {
                setCustomRoutes(JSON.parse(savedRoutes));
            } catch (error) {
                console.error('加载自定义航线失败:', error);
            }
        }
    }, []);

    // 保存自定义航线到localStorage
    const saveToLocalStorage = (routes) => {
        try {
            localStorage.setItem('customRoutes', JSON.stringify(routes));
        } catch (error) {
            console.error('保存自定义航线失败:', error);
            message.error('保存失败');
        }
    };

    // 验证坐标有效性
    const validateCoords = (lon, lat) => {
        const validation = validateCoordinates(lon, lat);
        if (!validation.isValid) {
            message.error(validation.errors.join(', '));
            return false;
        }
        return true;
    };



    // 添加航路点
    const handleAddWaypoint = (values) => {
        const { lon, lat, alt, name } = values;

        if (!validateCoords(lon, lat)) {
            return;
        }

        const newWaypoint = {
            id: Date.now(),
            name: name || `航路点${currentRoute.waypoints.length + 1}`,
            Lon: lon,
            Lat: lat,
            Alt: alt || 0
        };

        const updatedWaypoints = [...currentRoute.waypoints, newWaypoint];
        setCurrentRoute({
            ...currentRoute,
            waypoints: updatedWaypoints
        });

        waypointForm.resetFields();
        setIsModalVisible(false);
        message.success('航路点添加成功');
    };

    // 编辑航路点
    const handleEditWaypoint = (waypoint) => {
        setEditingWaypoint(waypoint);
        waypointForm.setFieldsValue({
            name: waypoint.name,
            lon: waypoint.Lon,
            lat: waypoint.Lat,
            alt: waypoint.Alt
        });
        setIsModalVisible(true);
    };

    // 更新航路点
    const handleUpdateWaypoint = (values) => {
        const { lon, lat, alt, name } = values;

        if (!validateCoords(lon, lat)) {
            return;
        }

        const updatedWaypoints = currentRoute.waypoints.map(wp => 
            wp.id === editingWaypoint.id 
                ? { ...wp, name, Lon: lon, Lat: lat, Alt: alt || 0 }
                : wp
        );

        setCurrentRoute({
            ...currentRoute,
            waypoints: updatedWaypoints
        });

        setEditingWaypoint(null);
        waypointForm.resetFields();
        setIsModalVisible(false);
        message.success('航路点更新成功');
    };

    // 删除航路点
    const handleDeleteWaypoint = (waypointId) => {
        const updatedWaypoints = currentRoute.waypoints.filter(wp => wp.id !== waypointId);
        setCurrentRoute({
            ...currentRoute,
            waypoints: updatedWaypoints
        });
        message.success('航路点删除成功');
    };

    // 保存航线
    const handleSaveRoute = async () => {
        if (!currentRoute.name.trim()) {
            message.error('请输入航线名称');
            return;
        }

        if (currentRoute.waypoints.length < 2) {
            message.error('航线至少需要2个航路点');
            return;
        }

        try {
            // 保存到文件系统（模拟）
            const saveResult = await saveCustomRouteToFile(currentRoute);

            if (saveResult.success) {
                const newRoute = {
                    ...currentRoute,
                    id: Date.now(),
                    createdAt: new Date().toISOString(),
                    stats: saveResult.stats,
                    fileName: saveResult.fileName,
                    filePath: saveResult.filePath
                };

                const updatedRoutes = [...customRoutes, newRoute];
                setCustomRoutes(updatedRoutes);
                saveToLocalStorage(updatedRoutes);

                // 添加到Redux store
                dispatch(loadRouteData({
                    name: newRoute.name,
                    route: newRoute.waypoints
                }));

                // 重置表单
                setCurrentRoute({
                    name: '',
                    description: '',
                    waypoints: []
                });
                routeForm.resetFields();

                message.success(`航线保存成功！文件：${saveResult.fileName}`);
            } else {
                message.error(`保存失败：${saveResult.error}`);
            }
        } catch (error) {
            console.error('保存航线时出错:', error);
            message.error('保存航线时出现错误');
        }
    };

    // 预览航线
    const handlePreviewRoute = (route) => {
        if (route.waypoints.length > 0) {
            const firstPoint = route.waypoints[0];
            dispatch(flyTo({
                lon: firstPoint.Lon,
                lat: firstPoint.Lat,
                height: 10000
            }));

            // 显示航线
            dispatch(loadRouteData({
                name: route.name,
                route: route.waypoints
            }));
            dispatch(setDisplayRouteList([{
                name: route.name,
                key: route.id
            }]));

            message.success(`正在预览航线: ${route.name}`);
        }
    };

    // 删除自定义航线
    const handleDeleteRoute = async (routeId) => {
        try {
            const routeToDelete = customRoutes.find(route => route.id === routeId);

            if (routeToDelete && routeToDelete.fileName) {
                // 从文件系统删除
                const deleteSuccess = await deleteCustomRoute(routeToDelete.fileName);

                if (!deleteSuccess) {
                    console.warn('从文件系统删除失败，但继续删除本地记录');
                }
            }

            // 从本地状态删除
            const updatedRoutes = customRoutes.filter(route => route.id !== routeId);
            setCustomRoutes(updatedRoutes);
            saveToLocalStorage(updatedRoutes);

            message.success('航线删除成功');
        } catch (error) {
            console.error('删除航线时出错:', error);
            message.error('删除航线时出现错误');
        }
    };

    // 导入航线
    const handleImportRoute = async (file) => {
        try {
            const importedRoute = await importRouteFromJSON(file);

            // 添加到自定义航线列表
            const newRoute = {
                ...importedRoute,
                id: Date.now(),
                createdAt: new Date().toISOString(),
                stats: calculateRouteStats(importedRoute.waypoints)
            };

            const updatedRoutes = [...customRoutes, newRoute];
            setCustomRoutes(updatedRoutes);
            saveToLocalStorage(updatedRoutes);

            message.success(`航线 "${importedRoute.name}" 导入成功`);
        } catch (error) {
            message.error(`导入失败: ${error.message}`);
        }
    };

    // 导出航线
    const handleExportRoute = (route, format = 'json') => {
        try {
            if (format === 'json') {
                exportRouteAsJSON(route);
            } else if (format === 'csv') {
                exportRouteAsCSV(route);
            }
            message.success(`航线导出成功 (${format.toUpperCase()})`);
        } catch (error) {
            message.error(`导出失败: ${error.message}`);
        }
    };

    // 航路点表格列定义
    const waypointColumns = [
        {
            title: '序号',
            dataIndex: 'index',
            key: 'index',
            width: 60,
            render: (_, __, index) => index + 1
        },
        {
            title: '名称',
            dataIndex: 'name',
            key: 'name',
            width: 120
        },
        {
            title: '经度',
            dataIndex: 'Lon',
            key: 'Lon',
            width: 100,
            render: (value) => value.toFixed(6)
        },
        {
            title: '纬度',
            dataIndex: 'Lat',
            key: 'Lat',
            width: 100,
            render: (value) => value.toFixed(6)
        },
        {
            title: '高度(m)',
            dataIndex: 'Alt',
            key: 'Alt',
            width: 80
        },
        {
            title: '操作',
            key: 'actions',
            width: 120,
            render: (_, record) => (
                <Space size="small">
                    <Tooltip title="编辑">
                        <Button
                            type="text"
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => handleEditWaypoint(record)}
                        />
                    </Tooltip>
                    <Tooltip title="删除">
                        <Popconfirm
                            title="确定删除此航路点？"
                            onConfirm={() => handleDeleteWaypoint(record.id)}
                            okText="确定"
                            cancelText="取消"
                        >
                            <Button
                                type="text"
                                size="small"
                                danger
                                icon={<DeleteOutlined />}
                            />
                        </Popconfirm>
                    </Tooltip>
                </Space>
            )
        }
    ];

    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            {/* 航线创建区域 */}
            <Card 
                title={
                    <Space>
                        <EnvironmentOutlined />
                        <span>创建自定义航线</span>
                    </Space>
                }
                size="small"
                style={{ marginBottom: '16px' }}
            >
                <Form
                    form={routeForm}
                    layout="vertical"
                    size="small"
                >
                    <Form.Item
                        label="航线名称"
                        name="routeName"
                        rules={[{ required: true, message: '请输入航线名称' }]}
                    >
                        <Input
                            placeholder="输入航线名称"
                            value={currentRoute.name}
                            onChange={(e) => setCurrentRoute({
                                ...currentRoute,
                                name: e.target.value
                            })}
                        />
                    </Form.Item>
                    
                    <Form.Item label="描述" name="description">
                        <Input.TextArea
                            placeholder="输入航线描述（可选）"
                            rows={2}
                            value={currentRoute.description}
                            onChange={(e) => setCurrentRoute({
                                ...currentRoute,
                                description: e.target.value
                            })}
                        />
                    </Form.Item>
                </Form>

                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                    <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => setIsModalVisible(true)}
                        size="small"
                    >
                        添加航路点
                    </Button>
                    
                    <Space>
                        <Upload
                            accept=".json"
                            beforeUpload={(file) => {
                                handleImportRoute(file);
                                return false; // 阻止自动上传
                            }}
                            showUploadList={false}
                        >
                            <Button
                                icon={<UploadOutlined />}
                                size="small"
                            >
                                导入
                            </Button>
                        </Upload>

                        <Button
                            type="default"
                            icon={<SaveOutlined />}
                            onClick={handleSaveRoute}
                            disabled={currentRoute.waypoints.length < 2}
                            size="small"
                        >
                            保存航线
                        </Button>
                    </Space>
                </Space>

                {/* 航路点列表 */}
                {currentRoute.waypoints.length > 0 && (
                    <div style={{ marginTop: '16px' }}>
                        <Text strong>航路点列表 ({currentRoute.waypoints.length}个)</Text>
                        {currentRoute.waypoints.length >= 2 && (
                            <div style={{ marginTop: '8px' }}>
                                <Tag color="blue">
                                    总距离: {calculateRouteStats(currentRoute.waypoints).totalDistance} km
                                </Tag>
                                <Tag color="green">
                                    预计飞行时间: {calculateRouteStats(currentRoute.waypoints).estimatedTime} 小时
                                </Tag>
                            </div>
                        )}
                        
                        <Table
                            columns={waypointColumns}
                            dataSource={currentRoute.waypoints}
                            rowKey="id"
                            size="small"
                            pagination={false}
                            style={{ marginTop: '8px' }}
                            scroll={{ y: 200 }}
                        />
                    </div>
                )}
            </Card>

            {/* 已保存的航线列表 */}
            <Card 
                title="已保存的航线"
                size="small"
                style={{ flex: 1, overflow: 'hidden' }}
                bodyStyle={{ height: 'calc(100% - 57px)', overflow: 'auto' }}
            >
                {customRoutes.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                        <Text type="secondary">暂无自定义航线</Text>
                    </div>
                ) : (
                    <Space direction="vertical" style={{ width: '100%' }} size="small">
                        {customRoutes.map(route => (
                            <Card
                                key={route.id}
                                size="small"
                                title={
                                    <Space>
                                        <Text strong>{route.name}</Text>
                                        <Tag color="blue">{route.waypoints.length}个航路点</Tag>
                                    </Space>
                                }
                                extra={
                                    <Space size="small">
                                        <Tooltip title="预览">
                                            <Button
                                                type="text"
                                                size="small"
                                                icon={<EyeOutlined />}
                                                onClick={() => handlePreviewRoute(route)}
                                            />
                                        </Tooltip>
                                        <Tooltip title="导出">
                                            <Button
                                                type="text"
                                                size="small"
                                                icon={<DownloadOutlined />}
                                                onClick={() => handleExportRoute(route)}
                                            />
                                        </Tooltip>
                                        <Tooltip title="删除">
                                            <Popconfirm
                                                title="确定删除此航线？"
                                                onConfirm={() => handleDeleteRoute(route.id)}
                                                okText="确定"
                                                cancelText="取消"
                                            >
                                                <Button
                                                    type="text"
                                                    size="small"
                                                    danger
                                                    icon={<DeleteOutlined />}
                                                />
                                            </Popconfirm>
                                        </Tooltip>
                                    </Space>
                                }
                            >
                                {route.description && (
                                    <Text type="secondary" style={{ fontSize: '12px' }}>
                                        {route.description}
                                    </Text>
                                )}
                                {route.stats && (
                                    <div style={{ marginTop: '8px' }}>
                                        <Tag size="small" color="blue">
                                            {route.stats.totalDistance} km
                                        </Tag>
                                        <Tag size="small" color="green">
                                            {route.stats.estimatedTime} 小时
                                        </Tag>
                                    </div>
                                )}
                            </Card>
                        ))}
                    </Space>
                )}
            </Card>

            {/* 添加/编辑航路点模态框 */}
            <Modal
                title={editingWaypoint ? "编辑航路点" : "添加航路点"}
                open={isModalVisible}
                onCancel={() => {
                    setIsModalVisible(false);
                    setEditingWaypoint(null);
                    waypointForm.resetFields();
                }}
                footer={null}
                width={400}
            >
                <Form
                    form={waypointForm}
                    layout="vertical"
                    onFinish={editingWaypoint ? handleUpdateWaypoint : handleAddWaypoint}
                >
                    <Form.Item
                        label="航路点名称"
                        name="name"
                        rules={[{ required: true, message: '请输入航路点名称' }]}
                    >
                        <Input placeholder="例如: 起飞点、转弯点1" />
                    </Form.Item>

                    <Form.Item
                        label="经度"
                        name="lon"
                        rules={[
                            { required: true, message: '请输入经度' },
                            { type: 'number', min: -180, max: 180, message: '经度范围: -180 到 180' }
                        ]}
                    >
                        <InputNumber
                            placeholder="例如: 110.915682"
                            style={{ width: '100%' }}
                            precision={6}
                            step={0.000001}
                        />
                    </Form.Item>

                    <Form.Item
                        label="纬度"
                        name="lat"
                        rules={[
                            { required: true, message: '请输入纬度' },
                            { type: 'number', min: -90, max: 90, message: '纬度范围: -90 到 90' }
                        ]}
                    >
                        <InputNumber
                            placeholder="例如: 21.976932"
                            style={{ width: '100%' }}
                            precision={6}
                            step={0.000001}
                        />
                    </Form.Item>

                    <Form.Item
                        label="高度 (米)"
                        name="alt"
                        rules={[
                            { type: 'number', min: 0, max: 50000, message: '高度范围: 0 到 50000 米' }
                        ]}
                    >
                        <InputNumber
                            placeholder="例如: 10000"
                            style={{ width: '100%' }}
                            min={0}
                            max={50000}
                        />
                    </Form.Item>

                    <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
                        <Space>
                            <Button onClick={() => {
                                setIsModalVisible(false);
                                setEditingWaypoint(null);
                                waypointForm.resetFields();
                            }}>
                                取消
                            </Button>
                            <Button type="primary" htmlType="submit">
                                {editingWaypoint ? '更新' : '添加'}
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}
