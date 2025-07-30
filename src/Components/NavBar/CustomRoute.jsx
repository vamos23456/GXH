/**
 * 航线自定义组件
 * 允许用户创建自定义飞行路线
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
    Tag,
    Tooltip,
    Select
} from 'antd';
import {
    PlusOutlined,
    DeleteOutlined,
    SaveOutlined,
    EnvironmentOutlined
} from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { loadRouteData, setDisplayRouteList, setShowRoute } from '@/store/flightSlice';
import { flyTo } from '@/store/cameraMovingSlice';
import {
    saveCustomRouteToFile,
    downloadCSVFile
} from '@/util/CustomRouteManager';

const { Text } = Typography;
const { Option } = Select;

export default function CustomRoute() {
    const dispatch = useDispatch();
    
    // 状态管理
    const [currentRoute, setCurrentRoute] = useState({
        name: '',
        description: '',
        airport: '',
        waypoints: []
    });
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [editingWaypoint, setEditingWaypoint] = useState(null);
    const [waypointForm] = Form.useForm();
    const [routeForm] = Form.useForm();
    const [availableAirports, setAvailableAirports] = useState([]);

    // 加载可用机场数据
    useEffect(() => {
        loadAvailableAirports();
    }, []);

    const loadAvailableAirports = () => {
        const airports = [
            { id: 'hkg', name: '香港国际机场' },
            { id: 'can', name: '广州白云机场' },
            { id: 'custom', name: '自定义航线' }
        ];
        setAvailableAirports(airports);
    };

    const validateCoords = (lon, lat) => {
        return lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90;
    };

    const handleAddWaypoint = (values) => {
        if (!validateCoords(values.longitude, values.latitude)) {
            message.error('经纬度坐标无效');
            return;
        }

        const newWaypoint = {
            id: Date.now().toString(),
            name: values.name,
            Lat: values.latitude,
            Lon: values.longitude,
            Alt: values.altitude || 0
        };

        setCurrentRoute(prev => ({
            ...prev,
            waypoints: [...prev.waypoints, newWaypoint]
        }));

        waypointForm.resetFields();
        message.success('航路点添加成功');
    };

    const handleEditWaypoint = (waypoint) => {
        setEditingWaypoint(waypoint);
        waypointForm.setFieldsValue({
            name: waypoint.name,
            latitude: waypoint.Lat,
            longitude: waypoint.Lon,
            altitude: waypoint.Alt
        });
        setIsModalVisible(true);
    };

    const handleUpdateWaypoint = (values) => {
        if (!validateCoords(values.longitude, values.latitude)) {
            message.error('经纬度坐标无效');
            return;
        }

        setCurrentRoute(prev => ({
            ...prev,
            waypoints: prev.waypoints.map(wp => 
                wp.id === editingWaypoint.id 
                    ? {
                        ...wp,
                        name: values.name,
                        Lat: values.latitude,
                        Lon: values.longitude,
                        Alt: values.altitude || 0
                    }
                    : wp
            )
        }));

        setIsModalVisible(false);
        setEditingWaypoint(null);
        waypointForm.resetFields();
        message.success('航路点更新成功');
    };

    const handleDeleteWaypoint = (waypointId) => {
        setCurrentRoute(prev => ({
            ...prev,
            waypoints: prev.waypoints.filter(wp => wp.id !== waypointId)
        }));
        message.success('航路点删除成功');
    };

    const handleSaveRoute = async () => {
        if (!currentRoute.name.trim()) {
            message.error('请输入航线名称');
            return;
        }

        if (!currentRoute.airport) {
            message.error('请选择机场');
            return;
        }

        if (currentRoute.waypoints.length < 2) {
            message.error('航线至少需要2个航路点');
            return;
        }

        try {
            // 保存到文件系统（模拟），自动保存到CUSTOM/route目录
            const saveResult = await saveCustomRouteToFile(currentRoute, 'CUSTOM');

            if (saveResult.success) {
                const newRoute = {
                    ...currentRoute,
                    id: Date.now(),
                    createdAt: new Date().toISOString(),
                    stats: saveResult.stats,
                    fileName: saveResult.fileName,
                    filePath: saveResult.filePath
                };

                // 保存到localStorage
                const existingRoutes = JSON.parse(localStorage.getItem('customRoutes') || '[]');
                const updatedRoutes = [...existingRoutes, newRoute];
                localStorage.setItem('customRoutes', JSON.stringify(updatedRoutes));

                // 添加到Redux store
                dispatch(loadRouteData({
                    name: newRoute.name,
                    route: newRoute.waypoints
                }));

                // 重置表单
                setCurrentRoute({
                    name: '',
                    description: '',
                    airport: '',
                    waypoints: []
                });
                routeForm.resetFields();

                // 自动下载CSV文件
                try {
                    downloadCSVFile(currentRoute.waypoints, currentRoute.name);
                    message.success(`航线保存成功！文件：${saveResult.fileName}，CSV文件已自动下载`);
                } catch (downloadError) {
                    console.warn('自动下载CSV文件失败:', downloadError);
                    message.success(`航线保存成功！文件：${saveResult.fileName}`);
                }
            } else {
                message.error(`保存失败：${saveResult.error}`);
            }
        } catch (error) {
            console.error('保存航线时出错:', error);
            message.error('保存航线时出现错误');
        }
    };

    const waypointColumns = [
        {
            title: '名称',
            dataIndex: 'name',
            key: 'name',
            render: (text) => <Text strong>{text}</Text>
        },
        {
            title: '纬度',
            dataIndex: 'Lat',
            key: 'lat',
            render: (value) => value?.toFixed(6)
        },
        {
            title: '经度',
            dataIndex: 'Lon',
            key: 'lon',
            render: (value) => value?.toFixed(6)
        },
        {
            title: '高度',
            dataIndex: 'Alt',
            key: 'alt',
            render: (value) => `${value || 0}m`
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
                            icon={<EnvironmentOutlined />}
                            onClick={() => handleEditWaypoint(record)}
                        />
                    </Tooltip>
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
                </Space>
            )
        }
    ];

    return (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <div>
                <Text type="secondary" style={{ fontSize: '12px' }}>创建新的自定义航线</Text>
            </div>

            {/* 航线基本信息 */}
            <Card size="small" title="航线信息">
                <Form
                    form={routeForm}
                    layout="vertical"
                    onFinish={handleSaveRoute}
                >
                    <Form.Item
                        name="name"
                        label="航线名称"
                        rules={[{ required: true, message: '请输入航线名称' }]}
                    >
                        <Input 
                            placeholder="请输入航线名称"
                            value={currentRoute.name}
                            onChange={(e) => setCurrentRoute(prev => ({ ...prev, name: e.target.value }))}
                        />
                    </Form.Item>

                    <Form.Item
                        name="description"
                        label="航线描述"
                    >
                        <Input.TextArea 
                            placeholder="请输入航线描述（可选）"
                            value={currentRoute.description}
                            onChange={(e) => setCurrentRoute(prev => ({ ...prev, description: e.target.value }))}
                            rows={2}
                        />
                    </Form.Item>

                    <Form.Item
                        name="airport"
                        label="机场"
                        rules={[{ required: true, message: '请选择机场' }]}
                    >
                        <Select
                            placeholder="选择机场"
                            value={currentRoute.airport}
                            onChange={(value) => setCurrentRoute(prev => ({ ...prev, airport: value }))}
                        >
                            {availableAirports.map(airport => (
                                <Option key={airport.id} value={airport.id}>
                                    {airport.name}
                                </Option>
                            ))}
                        </Select>
                    </Form.Item>
                </Form>
            </Card>

            {/* 航路点管理 */}
            <Card 
                size="small" 
                title={
                    <Space>
                        <span>航路点管理</span>
                        <Tag color="blue">{currentRoute.waypoints.length} 个航路点</Tag>
                    </Space>
                }
                extra={
                    <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => setIsModalVisible(true)}
                    >
                        添加航路点
                    </Button>
                }
            >
                {currentRoute.waypoints.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
                        <Text type="secondary">暂无航路点，请点击"添加航路点"开始创建</Text>
                    </div>
                ) : (
                    <Table
                        columns={waypointColumns}
                        dataSource={currentRoute.waypoints}
                        rowKey="id"
                        size="small"
                        pagination={false}
                        scroll={{ y: 200 }}
                    />
                )}
            </Card>

            {/* 保存按钮 */}
            <Button
                type="primary"
                icon={<SaveOutlined />}
                size="large"
                onClick={handleSaveRoute}
                disabled={currentRoute.waypoints.length < 2}
                style={{ width: '100%' }}
            >
                保存航线
            </Button>

            {/* 航路点编辑模态框 */}
            <Modal
                title={editingWaypoint ? "编辑航路点" : "添加航路点"}
                open={isModalVisible}
                onOk={editingWaypoint ? waypointForm.submit : waypointForm.submit}
                onCancel={() => {
                    setIsModalVisible(false);
                    setEditingWaypoint(null);
                    waypointForm.resetFields();
                }}
                okText="确定"
                cancelText="取消"
            >
                <Form
                    form={waypointForm}
                    layout="vertical"
                    onFinish={editingWaypoint ? handleUpdateWaypoint : handleAddWaypoint}
                >
                    <Form.Item
                        name="name"
                        label="航路点名称"
                        rules={[{ required: true, message: '请输入航路点名称' }]}
                    >
                        <Input placeholder="请输入航路点名称" />
                    </Form.Item>

                    <Form.Item
                        name="latitude"
                        label="纬度"
                        rules={[
                            { required: true, message: '请输入纬度' },
                            { type: 'number', min: -90, max: 90, message: '纬度范围：-90 到 90' }
                        ]}
                    >
                        <InputNumber
                            placeholder="纬度 (-90 到 90)"
                            style={{ width: '100%' }}
                            precision={6}
                        />
                    </Form.Item>

                    <Form.Item
                        name="longitude"
                        label="经度"
                        rules={[
                            { required: true, message: '请输入经度' },
                            { type: 'number', min: -180, max: 180, message: '经度范围：-180 到 180' }
                        ]}
                    >
                        <InputNumber
                            placeholder="经度 (-180 到 180)"
                            style={{ width: '100%' }}
                            precision={6}
                        />
                    </Form.Item>

                    <Form.Item
                        name="altitude"
                        label="高度 (米)"
                        rules={[
                            { type: 'number', min: 0, message: '高度不能为负数' }
                        ]}
                    >
                        <InputNumber
                            placeholder="高度 (米)"
                            style={{ width: '100%' }}
                            precision={0}
                        />
                    </Form.Item>
                </Form>
            </Modal>
        </Space>
    );
}
