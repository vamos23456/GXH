import { Card, Space, Typography, Form, Input, Button, Select, message, Tag, Tabs, Table, Popconfirm, Tooltip, DatePicker } from "antd";
import { PlusOutlined, SaveOutlined, DeleteOutlined, DownloadOutlined, EyeOutlined } from "@ant-design/icons";
import React, { useState, useEffect } from "react";
import { useDispatch } from "react-redux";
import { addFlights } from "@/store/flightSlice";
import moment from "moment";

const { Text, Title } = Typography;
const { Option } = Select;

export default function CustomFlightCreator() {
    const dispatch = useDispatch();
    const [form] = Form.useForm();
    const [loading, setLoading] = useState(false);
    const [availableRoutes, setAvailableRoutes] = useState([]);
    const [availableAirports, setAvailableAirports] = useState([]);
    const [createdFlights, setCreatedFlights] = useState([]);
    const [activeTab, setActiveTab] = useState('create');

    // 加载可用的机场和航线数据
    useEffect(() => {
        loadAvailableData();
        loadCreatedFlights();
    }, []);

    // 加载已创建的航班
    const loadCreatedFlights = () => {
        try {
            const flights = JSON.parse(localStorage.getItem('createdFlights') || '[]');
            setCreatedFlights(flights);
        } catch (error) {
            console.error('加载已创建航班失败:', error);
        }
    };

    const loadAvailableData = async () => {
        try {
            // 动态加载机场数据
            const airports = [
                { id: 'hkg', name: '香港国际机场' },
                { id: 'can', name: '广州白云机场' },
                { id: 'custom', name: '自定义航线' }
            ];
            setAvailableAirports(airports);

            // 动态加载所有机场的航线数据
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
                                airport: airport.id
                            });
                        });
                    }
                } catch (error) {
                    console.warn(`无法加载 ${airport.id} 的航线数据:`, error);
                }
            }

            // 加载自定义航线
            const customRoutes = localStorage.getItem('customRoutes');
            if (customRoutes) {
                try {
                    const parsedCustomRoutes = JSON.parse(customRoutes);
                    parsedCustomRoutes.forEach(route => {
                        allRoutes.push({
                            name: route.name,
                            airport: 'custom',
                            isCustom: true,
                            routeData: route
                        });
                    });
                } catch (error) {
                    console.warn('加载自定义航线失败:', error);
                }
            }

            setAvailableRoutes(allRoutes);
        } catch (error) {
            console.error('加载可用数据失败:', error);
        }
    };

    // 校验航线时间冲突
    const validateFlightTime = (rule, value) => {
        if (!value) return Promise.resolve();
        
        const newStart = value.toDate().getTime();
        const selectedRoute = form.getFieldValue('route');
        
        if (!selectedRoute) {
            return Promise.resolve();
        }
        
        const existingFlights = JSON.parse(localStorage.getItem('createdFlights') || '[]');
        const sameRouteFlights = existingFlights.filter(f => f.route === selectedRoute);
        
        for (const flight of sameRouteFlights) {
            if (flight.startTime) {
                const existStart = new Date(flight.startTime).getTime();
                if (Math.abs(newStart - existStart) < 15000) {
                    return Promise.reject('同一条航线两趟航班间隔需≥15秒');
                }
            }
        }
        
        return Promise.resolve();
    };

    const handleCreateFlight = async (values) => {
        setLoading(true);
        try {
            // 验证航班号格式
            if (!/^[A-Z0-9]{2,6}$/.test(values.flightName)) {
                message.error('航班号格式不正确，应为2-6位大写字母和数字组合');
                return;
            }

            // 检查航班号是否已存在
            const existingFlights = JSON.parse(localStorage.getItem('createdFlights') || '[]');
            if (existingFlights.find(flight => flight.name === values.flightName)) {
                message.error('航班号已存在，请使用其他航班号');
                return;
            }

            // 校验航线时间冲突
            if (values.startTime) {
                const newStart = values.startTime.toDate().getTime();
                const sameRouteFlights = existingFlights.filter(f => f.route === values.route);
                
                for (const flight of sameRouteFlights) {
                    if (flight.startTime) {
                        const existStart = new Date(flight.startTime).getTime();
                        if (Math.abs(newStart - existStart) < 15000) {
                            message.error('同一条航线两趟航班间隔需≥15秒，且不能同一时刻有两趟航班');
                            setLoading(false);
                            return;
                        }
                    }
                }
            }

            // 创建航班数据
            const flightData = {
                name: values.flightName,
                airport: values.airport,
                route: values.route,
                startTime: values.startTime ? values.startTime.toISOString() : null,
                createdAt: new Date().toISOString(),
                status: 'active'
            };

            // 生成文件名
            const fileName = `${values.flightName.toLowerCase()}.json`;
            
            // 更新manifest.json
            const manifestData = await updateManifest(fileName);
            
            // 显示创建结果并下载文件
            showCreationResult(fileName, flightData, manifestData);
            
            // 添加到Redux store
            dispatch(addFlights([flightData]));
            
            // 保存到本地存储
            existingFlights.push(flightData);
            localStorage.setItem('createdFlights', JSON.stringify(existingFlights));
            
            form.resetFields();
            
        } catch (error) {
            console.error('创建航班失败:', error);
            message.error('创建航班失败，请重试');
        } finally {
            setLoading(false);
        }
    };

    const showCreationResult = (fileName, flightData, manifestData) => {
        message.success('航班创建成功！');
        
        // 下载航班文件
        downloadFlightFile(fileName, flightData);
        
        // 延迟下载manifest文件
        setTimeout(() => {
            downloadManifestFile(manifestData);
        }, 1000);
    };

    const downloadFlightFile = (fileName, flightData) => {
        try {
            const dataStr = JSON.stringify(flightData, null, 2);
            const dataBlob = new Blob([dataStr], { type: 'application/json' });
            
            // 创建下载链接
            const link = document.createElement('a');
            link.href = URL.createObjectURL(dataBlob);
            link.download = fileName;
            
            // 直接触发点击，让浏览器显示"另存为"对话框
            link.click();
            
            // 清理URL对象
            URL.revokeObjectURL(link.href);
            
            message.info(`请选择保存位置，将航班文件保存到 public/data/flight/ 目录`);
            
            // 在控制台也显示文件内容，以防下载失败
            console.log('=== 航班文件内容 ===');
            console.log(dataStr);
            
        } catch (error) {
            console.error('下载航班文件失败:', error);
            message.error('文件下载失败，请检查浏览器设置');
        }
    };

    const downloadManifestFile = (manifestData) => {
        try {
            const manifestStr = JSON.stringify(manifestData, null, 2);
            const manifestBlob = new Blob([manifestStr], { type: 'application/json' });
            
            // 创建下载链接
            const link = document.createElement('a');
            link.href = URL.createObjectURL(manifestBlob);
            link.download = 'manifest.json';
            
            // 直接触发点击，让浏览器显示"另存为"对话框
            link.click();
            
            // 清理URL对象
            URL.revokeObjectURL(link.href);
            
            message.info('请选择保存位置，将 manifest.json 保存到 public/data/flight/ 目录');
            
            // 在控制台也显示文件内容
            console.log('=== manifest.json 内容 ===');
            console.log(manifestStr);
            
            // 显示完成提示
            setTimeout(() => {
                message.success('文件保存完成！请刷新页面查看新创建的航班');
            }, 2000);
            
        } catch (error) {
            console.error('下载manifest文件失败:', error);
            message.error('manifest文件下载失败，请检查浏览器设置');
        }
    };

    const updateManifest = async (fileName) => {
        try {
            // 读取现有的manifest.json
            const manifestUrl = `${process.env.PUBLIC_URL || ""}/data/flight/manifest.json`;
            const response = await fetch(manifestUrl);
            let manifest = [];
            
            if (response.ok) {
                manifest = await response.json();
            }
            
            // 添加新文件到manifest
            if (!manifest.find(item => item.name === fileName)) {
                manifest.push({ name: fileName });
            }
            
            return manifest;
            
        } catch (error) {
            console.error('更新manifest失败:', error);
            message.warning('manifest.json 更新失败，请手动添加新文件到manifest中');
            return [];
        }
    };

    const handleAirportChange = (airportId) => {
        // 根据选择的机场过滤可用航线
        const filteredRoutes = availableRoutes.filter(route => route.airport === airportId);
        form.setFieldsValue({ route: undefined, startTime: undefined });
    };

    const handleRouteChange = (routeName) => {
        // 当航线改变时，重新校验起飞时间
        const startTime = form.getFieldValue('startTime');
        if (startTime) {
            form.validateFields(['startTime']);
        }
    };

    // 删除已创建的航班
    const handleDeleteFlight = (flightName) => {
        try {
            const updatedFlights = createdFlights.filter(flight => flight.name !== flightName);
            setCreatedFlights(updatedFlights);
            localStorage.setItem('createdFlights', JSON.stringify(updatedFlights));
            message.success('航班删除成功');
        } catch (error) {
            console.error('删除航班失败:', error);
            message.error('删除航班失败');
        }
    };

    // 重新下载航班文件
    const handleRedownloadFlight = (flight) => {
        const fileName = `${flight.name.toLowerCase()}.json`;
        const flightData = {
            name: flight.name,
            airport: flight.airport,
            route: flight.route,
            startTime: flight.startTime
        };
        downloadFlightFile(fileName, flightData);
    };

        // 航班管理表格列定义
    const flightColumns = [
        {
            title: '航班号',
            dataIndex: 'name',
            key: 'name',
            width: 120,
            render: (text) => <Text strong>{text}</Text>
        },
        {
            title: '机场',
            dataIndex: 'airport',
            key: 'airport',
            width: 100,
            render: (text) => {
                const airport = availableAirports.find(a => a.id === text);
                return airport ? airport.name : text.toUpperCase();
            }
        },
        {
            title: '航线',
            dataIndex: 'route',
            key: 'route',
            width: 150,
            render: (text) => <Text code>{text}</Text>
        },
        {
            title: '起飞时间',
            dataIndex: 'startTime',
            key: 'startTime',
            width: 150,
            render: (text) => text ? moment(text).format('YYYY-MM-DD HH:mm:ss') : '-'
        },
        {
            title: '创建时间',
            dataIndex: 'createdAt',
            key: 'createdAt',
            width: 120,
            render: (text) => new Date(text).toLocaleDateString()
        },
        {
            title: '操作',
            key: 'actions',
            width: 120,
            render: (_, record) => (
                <Space size="small">
                    <Tooltip title="重新下载">
                        <Button
                            type="text"
                            size="small"
                            icon={<DownloadOutlined />}
                            onClick={() => handleRedownloadFlight(record)}
                        />
                    </Tooltip>
                    <Tooltip title="删除">
                        <Popconfirm
                            title="确定删除此航班？"
                            onConfirm={() => handleDeleteFlight(record.name)}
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
        <Card
            title={
                <Space>
                    <PlusOutlined />
                    <span>航班管理</span>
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
                items={[
                    {
                        key: 'create',
                        label: '创建航班',
                        children: (
                            <Space direction="vertical" style={{ width: "100%" }} size="middle">
                                <div>
                                    <Text type="secondary" style={{ fontSize: '12px' }}>
                                        创建新的航班计划文件
                                    </Text>
                                </div>

                                <Form
                                    form={form}
                                    layout="vertical"
                                    onFinish={handleCreateFlight}
                                    style={{ width: '100%' }}
                                >
                                    <Form.Item
                                        label="航班号"
                                        name="flightName"
                                        rules={[
                                            { required: true, message: '请输入航班号' },
                                            { pattern: /^[A-Z0-9]{2,6}$/, message: '航班号应为2-6位大写字母和数字组合' }
                                        ]}
                                    >
                                        <Input placeholder="例如: CZ234" />
                                    </Form.Item>

                                    <Form.Item
                                        label="机场"
                                        name="airport"
                                        rules={[{ required: true, message: '请选择机场' }]}
                                    >
                                        <Select 
                                            placeholder="选择机场"
                                            onChange={handleAirportChange}
                                        >
                                            {availableAirports.map(airport => (
                                                <Option key={airport.id} value={airport.id}>
                                                    {airport.name} ({airport.id.toUpperCase()})
                                                </Option>
                                            ))}
                                        </Select>
                                    </Form.Item>

                                    <Form.Item
                                        label="航线"
                                        name="route"
                                        rules={[{ required: true, message: '请选择航线' }]}
                                    >
                                        <Select 
                                            placeholder="选择航线"
                                            onChange={handleRouteChange}
                                        >
                                            {availableRoutes
                                                .filter(route => !form.getFieldValue('airport') || route.airport === form.getFieldValue('airport'))
                                                .map(route => (
                                                    <Option key={route.name} value={route.name}>
                                                        {route.name}
                                                        {route.isCustom && <Tag color="blue" style={{ marginLeft: '8px' }}>自定义</Tag>}
                                                    </Option>
                                                ))
                                            }
                                        </Select>
                                    </Form.Item>

                                    <Form.Item
                                        label="起飞时间"
                                        name="startTime"
                                        rules={[
                                            { required: true, message: '请选择起飞时间' },
                                            { validator: validateFlightTime }
                                        ]}
                                    >
                                        <DatePicker
                                            showTime={{ 
                                                format: 'HH:mm:ss',
                                                defaultValue: moment('00:00:00', 'HH:mm:ss')
                                            }}
                                            format="YYYY-MM-DD HH:mm:ss"
                                            placeholder="选择起飞时间"
                                            style={{ width: '100%' }}
                                        />
                                    </Form.Item>

                                    <Form.Item>
                                        <Button
                                            type="primary"
                                            icon={<SaveOutlined />}
                                            htmlType="submit"
                                            loading={loading}
                                            style={{ width: '100%' }}
                                        >
                                            创建航班文件
                                        </Button>
                                    </Form.Item>
                                </Form>

                                <div style={{ marginTop: '16px' }}>
                                    <Title level={5} style={{ fontSize: '14px', marginBottom: '8px' }}>
                                        使用说明
                                    </Title>
                                    <Text type="secondary" style={{ fontSize: '12px' }}>
                                        1. 填写航班信息后点击创建<br/>
                                        2. 系统会弹出文件保存对话框<br/>
                                        3. 选择保存位置到 public/data/flight/ 目录<br/>
                                        4. 保存完成后刷新页面即可看到新创建的航班
                                    </Text>
                                </div>
                            </Space>
                        )
                    },
                    {
                        key: 'manage',
                        label: '航班管理',
                        children: (
                            <div>
                                <div style={{ marginBottom: '16px' }}>
                                    <Text type="secondary" style={{ fontSize: '12px' }}>
                                        管理已创建的航班文件
                                    </Text>
                                </div>
                                
                                {createdFlights.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
                                        <Text type="secondary">暂无已创建的航班</Text>
                                    </div>
                                ) : (
                                    <Table
                                        columns={flightColumns}
                                        dataSource={createdFlights}
                                        rowKey="name"
                                        size="small"
                                        pagination={false}
                                        scroll={{ y: 300 }}
                                    />
                                )}
                            </div>
                        )
                    }
                ]}
            />
        </Card>
    );
} 