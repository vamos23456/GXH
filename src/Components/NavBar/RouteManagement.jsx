import React, { useState, useEffect } from 'react';
import { Card, Tabs, Space, Typography, Select, Button, Table, Tag, Tooltip, Popconfirm, message, Input } from 'antd';
import { 
    EnvironmentOutlined, 
    EyeOutlined, 
    DeleteOutlined, 
    CopyOutlined, 
    DownloadOutlined,
    PlusOutlined,
    CloudUploadOutlined
} from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { loadRouteData, setDisplayRouteList, setShowRoute } from '@/store/flightSlice';
import { flyTo } from '@/store/cameraMovingSlice';
import CustomRoute from './CustomRoute';
import {
    deleteCustomRoute,
    loadCustomRouteFile,
    loadCustomRouteManifest,
    saveCustomRouteToFile
} from '@/util/CustomRouteManager';
import { getUserErrorMessage } from '@/services/apiError';

const { Text } = Typography;
const { Option } = Select;

export default function RouteManagement() {
    const dispatch = useDispatch();
    const [activeTab, setActiveTab] = useState('import');
    const [availableAirports, setAvailableAirports] = useState([]);
    const [availableRoutes, setAvailableRoutes] = useState([]);
    const [selectedAirport, setSelectedAirport] = useState('');
    const [customRoutes, setCustomRoutes] = useState([]);
    const [selectedRouteKeys, setSelectedRouteKeys] = useState([]);
    const [selectedRouteRows, setSelectedRouteRows] = useState([]);
    const [selectedCustomRouteKeys, setSelectedCustomRouteKeys] = useState([]);
    const [selectedCustomRouteRows, setSelectedCustomRouteRows] = useState([]);

    // 加载数据
    useEffect(() => {
        loadAvailableData();
        loadCustomRoutes();

        const onCustomRoutesUpdated = () => {
            loadCustomRoutes();
        };
        window.addEventListener('custom-routes-updated', onCustomRoutesUpdated);
        return () => {
            window.removeEventListener('custom-routes-updated', onCustomRoutesUpdated);
        };
    }, []);

    // 加载可用的机场和航线数据
    const loadAvailableData = async () => {
        try {
            const airports = [
                { id: 'hkg', name: '香港国际机场' },
                { id: 'can', name: '广州白云机场' },
                { id: 'custom', name: '自定义航线' }
            ];
            setAvailableAirports(airports);

            const allRoutes = [];
            for (const airport of airports) {
                try {
                    const manifestUrl = `${process.env.PUBLIC_URL || ""}/data/airports/${airport.id.toUpperCase()}/manifest.json`;
                    const response = await fetch(manifestUrl);
                    if (response.ok) {
                        const routes = await response.json();
                        routes.forEach(route => {
                            allRoutes.push({
                                name: route.name.replace('.csv', ''),
                                airport: airport.id,
                                type: 'official',
                                key: `${airport.id}_${route.name}`
                            });
                        });
                    }
                } catch (error) {
                    console.warn(`无法加载 ${airport.id} 的航线数据:`, error);
                }
            }
            setAvailableRoutes(allRoutes);
        } catch (error) {
            console.error('加载可用数据失败:', error);
        }
    };

    // 加载自定义航线
    const loadCustomRoutes = async () => {
        try {
            const manifest = await loadCustomRouteManifest();
            const normalized = Array.isArray(manifest)
                ? manifest.map((item) => ({
                    ...item,
                    fileName: item.fileName || item.name,
                    name: item.displayName || item.name
                }))
                : [];
            setCustomRoutes(normalized);
        } catch (error) {
            console.error('加载自定义航线失败:', error);
            message.error(getUserErrorMessage(error, '加载自定义航线失败'));
        }
    };

    // 预览航线
    const handlePreviewRoute = async (route) => {
        try {
            let waypoints = [];
            
            // 如果是自定义航线，直接使用waypoints数据
            if (route.waypoints && route.waypoints.length > 0) {
                waypoints = route.waypoints;
            } else if (!route.airport || route.airport === 'custom') {
                const fileName = route.fileName || route.name;
                waypoints = await loadCustomRouteFile(fileName);
            } else {
                // 如果是官方航线，需要加载CSV文件
                const response = await fetch(`/data/airports/${route.airport.toUpperCase()}/route/${route.name}.csv`);
                if (response.ok) {
                    const csvText = await response.text();
                    waypoints = parseCSVToRouteData(csvText);
                } else {
                    throw new Error(`无法加载航线文件: ${route.name}`);
                }
            }

            if (waypoints.length > 0) {
                const firstPoint = waypoints[0];
                dispatch(flyTo({
                    lon: firstPoint.Lon || firstPoint.longitude,
                    lat: firstPoint.Lat || firstPoint.latitude,
                    height: 10000
                }));

                // 加载航线数据到Redux store
                dispatch(loadRouteData({
                    name: route.name,
                    route: waypoints
                }));

                // 设置显示航线列表
                dispatch(setDisplayRouteList([{
                    name: route.displayName || route.name,
                    key: route.key || route.name
                }]));

                // 确保航线显示开关开启
                dispatch(setShowRoute(true));

                message.success(`正在预览航线: ${route.displayName || route.name}`);
            } else {
                message.warning('该航线暂无航路点数据');
            }
        } catch (error) {
            console.error('预览航线失败:', error);
            message.error(`预览航线失败: ${getUserErrorMessage(error, '请求失败')}`);
        }
    };

    // 解析CSV文本为航线数据
    const parseCSVToRouteData = (csvText) => {
        const lines = csvText.trim().split('\n');
        if (lines.length < 2) {
            throw new Error('CSV文件格式无效');
        }

        const headers = lines[0].split(',').map(h => h.trim());
        const waypoints = [];

        for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',').map(v => v.trim());
            if (values.length < headers.length || !values.some(v => v)) {
                continue; // 跳过空行或无效行
            }

            const waypoint = {};
            headers.forEach((header, index) => {
                const value = values[index];
                switch (header.toLowerCase()) {
                    case 'num':
                        waypoint.Num = parseInt(value) || 0;
                        break;
                    case 'id':
                        waypoint.Id = value;
                        break;
                    case 'lat':
                        waypoint.Lat = parseFloat(value);
                        break;
                    case 'lon':
                        waypoint.Lon = parseFloat(value);
                        break;
                    case 'alt':
                        waypoint.Alt = parseFloat(value) || 0;
                        break;
                    default:
                        waypoint[header] = value;
                }
            });

            if (waypoint.Lat && waypoint.Lon) {
                waypoints.push(waypoint);
            }
        }

        return waypoints;
    };

    // 删除自定义航线
    const handleDeleteRoute = async (fileName) => {
        try {
            await deleteCustomRoute(fileName);
            await loadCustomRoutes();
            message.success('航线删除成功');
        } catch (error) {
            console.error('删除航线失败:', error);
            message.error(getUserErrorMessage(error, '删除航线失败'));
        }
    };

    // 复制航线
    const handleDuplicateRoute = async (route) => {
        try {
            const sourceFileName = route.fileName || route.name;
            const waypoints = route.waypoints && route.waypoints.length > 0
                ? route.waypoints
                : await loadCustomRouteFile(sourceFileName);
            const routePayload = {
                name: `${route.displayName || route.name}_副本`,
                description: route.description || '',
                waypoints
            };
            await saveCustomRouteToFile(routePayload, 'CUSTOM');
            await loadCustomRoutes();
            message.success('航线复制成功');
        } catch (error) {
            console.error('复制航线失败:', error);
            message.error(`复制航线失败: ${getUserErrorMessage(error, '请求失败')}`);
        }
    };

    // 获取过滤后的航线
    const getFilteredRoutes = () => {
        let filtered = availableRoutes;
        
        if (selectedAirport) {
            filtered = filtered.filter(route => route.airport === selectedAirport);
        }
        
        return filtered;
    };

    // 航线选择配置
    const routeSelection = {
        selectedRowKeys: selectedRouteKeys,
        onChange: (keys, rows) => {
            setSelectedRouteKeys(keys);
            setSelectedRouteRows(rows);
        }
    };

    // 自定义航线选择配置
    const customRouteSelection = {
        selectedRowKeys: selectedCustomRouteKeys,
        onChange: (keys, rows) => {
            setSelectedCustomRouteKeys(keys);
            setSelectedCustomRouteRows(rows);
        }
    };

    // 显示勾选的航线
    const handleDisplaySelectedRoutes = async () => {
        if (selectedRouteRows.length === 0) {
            message.warning('请先选择要显示的航线');
            return;
        }

        try {
            const displayRoutes = [];
            
            for (const route of selectedRouteRows) {
                let waypoints = [];
                
                // 如果是自定义航线，直接使用waypoints数据
                if (route.waypoints && route.waypoints.length > 0) {
                    waypoints = route.waypoints;
                } else {
                    // 如果是官方航线，需要加载CSV文件
                    const response = await fetch(`/data/airports/${route.airport.toUpperCase()}/route/${route.name}.csv`);
                    if (response.ok) {
                        const csvText = await response.text();
                        waypoints = parseCSVToRouteData(csvText);
                    } else {
                        console.warn(`无法加载航线文件: ${route.name}`);
                        continue;
                    }
                }

                if (waypoints.length > 0) {
                    // 加载航线数据到Redux store
                    dispatch(loadRouteData({
                        name: route.name,
                        route: waypoints
                    }));

                    displayRoutes.push({
                        name: route.name,
                        key: route.id || route.name
                    });
                }
            }

            if (displayRoutes.length > 0) {
                // 设置显示航线列表
                dispatch(setDisplayRouteList(displayRoutes));
                // 确保航线显示开关开启
                dispatch(setShowRoute(true));
                message.success(`已显示 ${displayRoutes.length} 条航线`);
            } else {
                message.warning('没有可显示的航线数据');
            }
        } catch (error) {
            console.error('显示航线失败:', error);
            message.error(`显示航线失败: ${getUserErrorMessage(error, '请求失败')}`);
        }
    };

    // 显示勾选的自定义航线
    const handleDisplaySelectedCustomRoutes = async () => {
        if (selectedCustomRouteRows.length === 0) {
            message.warning('请先选择要显示的自定义航线');
            return;
        }

        try {
            const displayRoutes = [];
            
            for (const route of selectedCustomRouteRows) {
                const routeFileName = route.fileName || route.name;
                const waypoints = route.waypoints && route.waypoints.length > 0
                    ? route.waypoints
                    : await loadCustomRouteFile(routeFileName);
                if (waypoints.length > 0) {
                    dispatch(loadRouteData({
                        name: route.displayName || route.name,
                        route: waypoints
                    }));

                    displayRoutes.push({
                        name: route.displayName || route.name,
                        key: route.key || route.name
                    });
                }
            }

            if (displayRoutes.length > 0) {
                // 设置显示航线列表
                dispatch(setDisplayRouteList(displayRoutes));
                // 确保航线显示开关开启
                dispatch(setShowRoute(true));
                message.success(`已显示 ${displayRoutes.length} 条自定义航线`);
            } else {
                message.warning('没有可显示的自定义航线数据');
            }
        } catch (error) {
            console.error('显示自定义航线失败:', error);
            message.error(`显示自定义航线失败: ${getUserErrorMessage(error, '请求失败')}`);
        }
    };

    // 清除所有显示的航线
    const handleClearAllRoutes = () => {
        dispatch(setDisplayRouteList([]));
        dispatch(setShowRoute(false));
        message.success('已清除所有显示的航线');
    };

    // 航线导入表格列定义
    const routeColumns = [
        {
            title: '航线名称',
            dataIndex: 'name',
            key: 'name',
            render: (text) => <Text strong>{text}</Text>
        },
        {
            title: '机场',
            dataIndex: 'airport',
            key: 'airport',
            render: (text) => {
                const airport = availableAirports.find(a => a.id === text);
                return airport ? airport.name : text.toUpperCase();
            }
        },
        {
            title: '类型',
            dataIndex: 'type',
            key: 'type',
            render: (type) => type === 'official' ? <Tag color="blue">官方</Tag> : <Tag color="green">自定义</Tag>
        },
        {
            title: '操作',
            key: 'actions',
            width: 80,
            render: (_, record) => (
                <Tooltip title="预览">
                    <Button
                        type="text"
                        size="small"
                        icon={<EyeOutlined />}
                        onClick={() => handlePreviewRoute(record)}
                    />
                </Tooltip>
            )
        }
    ];

    // 自定义航线管理表格列定义
    const customRouteColumns = [
        {
            title: '航线名称',
            dataIndex: 'name',
            key: 'name',
            render: (text) => <Text strong>{text}</Text>
        },
        {
            title: '航路点',
            dataIndex: 'waypoints',
            key: 'waypoints',
            render: (waypoints) => (
                <Tag color="green">
                    {Array.isArray(waypoints) ? waypoints.length : Number(waypoints || 0)}
                </Tag>
            )
        },
        {
            title: '创建时间',
            dataIndex: 'createdAt',
            key: 'createdAt',
            render: (text) => new Date(text).toLocaleDateString()
        },
        {
            title: '操作',
            key: 'actions',
            width: 150,
            render: (_, record) => (
                <Space size="small">
                    <Tooltip title="预览">
                        <Button
                            type="text"
                            size="small"
                            icon={<EyeOutlined />}
                            onClick={() => handlePreviewRoute(record)}
                        />
                    </Tooltip>
                    <Tooltip title="复制">
                        <Button
                            type="text"
                            size="small"
                            icon={<CopyOutlined />}
                            onClick={() => handleDuplicateRoute(record)}
                        />
                    </Tooltip>
                    <Popconfirm
                        title="确定删除此航线？"
                        onConfirm={() => handleDeleteRoute(record.fileName || record.name)}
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

    const items = [
        {
            key: 'import',
            label: (
                <Space>
                    <CloudUploadOutlined />
                    <span>航线导入</span>
                </Space>
            ),
            children: (
                <Space direction="vertical" style={{ width: '100%' }} size="middle">
                    <div>
                        <Text type="secondary" style={{ fontSize: '12px' }}>选择机场查看可用航线</Text>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <Select
                            placeholder="选择机场"
                            value={selectedAirport}
                            onChange={setSelectedAirport}
                            style={{ flex: 1 }}
                            allowClear
                        >
                            {availableAirports.map(airport => (
                                <Option key={airport.id} value={airport.id}>
                                    {airport.name} ({airport.id.toUpperCase()})
                                </Option>
                            ))}
                        </Select>
                        <Button
                            size="small"
                            onClick={handleClearAllRoutes}
                            danger
                        >
                            清除航线
                        </Button>
                    </div>

                    <Table
                        rowSelection={routeSelection}
                        columns={routeColumns}
                        dataSource={getFilteredRoutes()}
                        size="small"
                        pagination={false}
                        rowKey="key"
                        scroll={{ y: 300 }}
                    />

                    <div style={{ marginTop: '8px', textAlign: 'center' }}>
                        <Button
                            type="primary"
                            size="small"
                            onClick={handleDisplaySelectedRoutes}
                            disabled={selectedRouteRows.length === 0}
                        >
                            显示勾选航线 ({selectedRouteRows.length})
                        </Button>
                    </div>

                    <div style={{ marginTop: '16px' }}>
                        <Text strong>自定义航线:</Text>
                        <Table
                            rowSelection={customRouteSelection}
                            columns={customRouteColumns}
                            dataSource={customRoutes}
                            size="small"
                            pagination={false}
                            rowKey={(record) => record.fileName || record.name}
                            scroll={{ y: 200 }}
                        />
                        <div style={{ marginTop: '8px', textAlign: 'center' }}>
                            <Button
                                type="primary"
                                size="small"
                                onClick={handleDisplaySelectedCustomRoutes}
                                disabled={selectedCustomRouteRows.length === 0}
                            >
                                显示勾选自定义航线 ({selectedCustomRouteRows.length})
                            </Button>
                        </div>
                    </div>
                </Space>
            )
        },
        {
            key: 'create',
            label: (
                <Space>
                    <PlusOutlined />
                    <span>创建航线</span>
                </Space>
            ),
            children: <CustomRoute />
        }
    ];

    return (
        <Card
            title={
                <Space>
                    <EnvironmentOutlined />
                    <span>航线管理</span>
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
            <Tabs 
                activeKey={activeTab}
                onChange={setActiveTab}
                items={items}
                style={{ height: '100%' }}
            />
        </Card>
    );
} 
