import { Card, Space, Typography, Form, Input, Button, Select, message, Tag, Tabs, Table, Popconfirm, Tooltip, DatePicker } from "antd";
import { PlusOutlined, SaveOutlined, DeleteOutlined } from "@ant-design/icons";
import React, { useState, useEffect } from "react";
import { useDispatch } from "react-redux";
import { addFlights } from "@/store/flightSlice";
import moment from "moment";
import { loadCustomRouteManifest } from "@/util/CustomRouteManager";
import { createFlight, deleteFlight, listFlights } from "@/services/flightService";
import { getUserErrorMessage } from "@/services/apiError";

const { Text, Title } = Typography;
const { Option } = Select;

export default function CustomFlightCreator() {
    const dispatch = useDispatch();
    const [form] = Form.useForm();
    const [loading, setLoading] = useState(false);
    const [availableRoutes, setAvailableRoutes] = useState([]);
    const [availableAirports, setAvailableAirports] = useState([]);
    const [createdFlights, setCreatedFlights] = useState([]);
    const [activeTab, setActiveTab] = useState("create");

    useEffect(() => {
        loadAvailableData();
        loadCreatedFlights();
    }, []);

    const loadCreatedFlights = async () => {
        try {
            const flights = await listFlights();
            setCreatedFlights(flights);
        } catch (error) {
            console.error("加载已创建航班失败:", error);
            message.error(getUserErrorMessage(error, "加载已创建航班失败"));
        }
    };

    const loadAvailableData = async () => {
        try {
            const airports = [
                { id: "hkg", name: "香港国际机场" },
                { id: "can", name: "广州白云机场" },
                { id: "custom", name: "自定义航线" }
            ];
            setAvailableAirports(airports);

            const allRoutes = [];
            for (const airport of airports) {
                try {
                    const manifestUrl = `${process.env.PUBLIC_URL || ""}/data/airports/${airport.id.toUpperCase()}/manifest.json`;
                    const response = await fetch(manifestUrl);
                    if (response.ok) {
                        const routes = await response.json();
                        routes.forEach((route) => {
                            allRoutes.push({
                                name: route.name.replace(".csv", ""),
                                airport: airport.id
                            });
                        });
                    }
                } catch (error) {
                    console.warn(`无法加载 ${airport.id} 的航线数据:`, error);
                }
            }

            try {
                const customRoutes = await loadCustomRouteManifest();
                customRoutes.forEach((route) => {
                    const fileName = route.fileName || route.name;
                    allRoutes.push({
                        name: String(fileName || "").replace(".csv", ""),
                        airport: "custom",
                        isCustom: true,
                        fileName
                    });
                });
            } catch (error) {
                console.warn("加载自定义航线失败:", error);
            }

            setAvailableRoutes(allRoutes);
        } catch (error) {
            console.error("加载可用数据失败:", error);
            message.error(getUserErrorMessage(error, "加载可用数据失败"));
        }
    };

    const validateFlightTime = (rule, value) => {
        if (!value) return Promise.resolve();
        const newStart = value.toDate().getTime();
        const selectedRoute = form.getFieldValue("route");
        if (!selectedRoute) return Promise.resolve();

        const sameRouteFlights = createdFlights.filter((f) => f.route === selectedRoute);
        for (const flight of sameRouteFlights) {
            if (flight.startTime) {
                const existStart = new Date(flight.startTime).getTime();
                if (Math.abs(newStart - existStart) < 15000) {
                    return Promise.reject("同一条航线两趟航班间隔需≥15秒");
                }
            }
        }
        return Promise.resolve();
    };

    const handleCreateFlight = async (values) => {
        setLoading(true);
        try {
            const flightName = String(values.flightName || "").toUpperCase();
            if (!/^[A-Z0-9]{2,6}$/.test(flightName)) {
                message.error("航班号格式不正确，应为2-6位大写字母和数字组合");
                return;
            }
            if (createdFlights.find((flight) => String(flight.name || "").toUpperCase() === flightName)) {
                message.error("航班号已存在，请使用其他航班号");
                return;
            }

            if (values.startTime) {
                const newStart = values.startTime.toDate().getTime();
                const sameRouteFlights = createdFlights.filter((f) => f.route === values.route);
                for (const flight of sameRouteFlights) {
                    if (flight.startTime) {
                        const existStart = new Date(flight.startTime).getTime();
                        if (Math.abs(newStart - existStart) < 15000) {
                            message.error("同一条航线两趟航班间隔需≥15秒，且不能同一时刻有两趟航班");
                            return;
                        }
                    }
                }
            }

            const flightData = {
                name: flightName,
                airport: values.airport,
                route: values.route,
                startTime: values.startTime ? values.startTime.toISOString() : null,
                createdAt: new Date().toISOString(),
                status: "active"
            };

            const result = await createFlight(flightData);
            if (!result?.success) {
                throw new Error("创建航班失败");
            }

            dispatch(addFlights([result.flight]));
            await loadCreatedFlights();
            form.resetFields();
            message.success(`航班创建成功：${result.fileName}`);
            window.dispatchEvent(new CustomEvent("flights-updated"));
        } catch (error) {
            console.error("创建航班失败:", error);
            message.error(`创建航班失败: ${getUserErrorMessage(error, "请重试")}`);
        } finally {
            setLoading(false);
        }
    };

    const handleAirportChange = () => {
        form.setFieldsValue({ route: undefined, startTime: undefined });
    };

    const handleRouteChange = () => {
        const startTime = form.getFieldValue("startTime");
        if (startTime) {
            form.validateFields(["startTime"]);
        }
    };

    const handleDeleteFlight = async (record) => {
        try {
            const fileName = record.fileName || `${String(record.name || "").toLowerCase()}.json`;
            await deleteFlight(fileName);
            await loadCreatedFlights();
            message.success("航班删除成功");
            window.dispatchEvent(new CustomEvent("flights-updated"));
        } catch (error) {
            console.error("删除航班失败:", error);
            message.error(`删除航班失败: ${getUserErrorMessage(error, "请求失败")}`);
        }
    };

    const flightColumns = [
        {
            title: "航班号",
            dataIndex: "name",
            key: "name",
            width: 120,
            render: (text) => <Text strong>{text}</Text>
        },
        {
            title: "机场",
            dataIndex: "airport",
            key: "airport",
            width: 100,
            render: (text) => {
                const airport = availableAirports.find((a) => a.id === text);
                return airport ? airport.name : String(text || "").toUpperCase();
            }
        },
        {
            title: "航线",
            dataIndex: "route",
            key: "route",
            width: 180,
            render: (text) => <Text code>{text}</Text>
        },
        {
            title: "起飞时间",
            dataIndex: "startTime",
            key: "startTime",
            width: 170,
            render: (text) => (text ? moment(text).format("YYYY-MM-DD HH:mm:ss") : "-")
        },
        {
            title: "创建时间",
            dataIndex: "createdAt",
            key: "createdAt",
            width: 120,
            render: (text) => (text ? new Date(text).toLocaleDateString() : "-")
        },
        {
            title: "操作",
            key: "actions",
            width: 90,
            render: (_, record) => (
                <Tooltip title="删除">
                    <Popconfirm
                        title="确定删除此航班？"
                        onConfirm={() => handleDeleteFlight(record)}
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
                border: "none",
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)"
            }}
            styles={{ body: { padding: "16px", height: "calc(100% - 57px)", overflow: "auto" } }}
        >
            <Tabs
                activeKey={activeTab}
                onChange={setActiveTab}
                items={[
                    {
                        key: "create",
                        label: "创建航班",
                        children: (
                            <Space direction="vertical" style={{ width: "100%" }} size="middle">
                                <div>
                                    <Text type="secondary" style={{ fontSize: "12px" }}>
                                        通过后端 API 创建航班计划文件
                                    </Text>
                                </div>

                                <Form
                                    form={form}
                                    layout="vertical"
                                    onFinish={handleCreateFlight}
                                    style={{ width: "100%" }}
                                >
                                    <Form.Item
                                        label="航班号"
                                        name="flightName"
                                        rules={[
                                            { required: true, message: "请输入航班号" },
                                            { pattern: /^[A-Z0-9]{2,6}$/, message: "航班号应为2-6位大写字母和数字组合" }
                                        ]}
                                    >
                                        <Input placeholder="例如: CZ234" />
                                    </Form.Item>

                                    <Form.Item
                                        label="机场"
                                        name="airport"
                                        rules={[{ required: true, message: "请选择机场" }]}
                                    >
                                        <Select placeholder="选择机场" onChange={handleAirportChange}>
                                            {availableAirports.map((airport) => (
                                                <Option key={airport.id} value={airport.id}>
                                                    {airport.name} ({airport.id.toUpperCase()})
                                                </Option>
                                            ))}
                                        </Select>
                                    </Form.Item>

                                    <Form.Item
                                        label="航线"
                                        name="route"
                                        rules={[{ required: true, message: "请选择航线" }]}
                                    >
                                        <Select placeholder="选择航线" onChange={handleRouteChange}>
                                            {availableRoutes
                                                .filter((route) => !form.getFieldValue("airport") || route.airport === form.getFieldValue("airport"))
                                                .map((route) => (
                                                    <Option key={route.name} value={route.name}>
                                                        {route.name}
                                                        {route.isCustom && <Tag color="blue" style={{ marginLeft: "8px" }}>自定义</Tag>}
                                                    </Option>
                                                ))}
                                        </Select>
                                    </Form.Item>

                                    <Form.Item
                                        label="起飞时间"
                                        name="startTime"
                                        rules={[
                                            { required: true, message: "请选择起飞时间" },
                                            { validator: validateFlightTime }
                                        ]}
                                    >
                                        <DatePicker
                                            showTime={{
                                                format: "HH:mm:ss",
                                                defaultValue: moment("00:00:00", "HH:mm:ss")
                                            }}
                                            format="YYYY-MM-DD HH:mm:ss"
                                            placeholder="选择起飞时间"
                                            style={{ width: "100%" }}
                                        />
                                    </Form.Item>

                                    <Form.Item>
                                        <Button
                                            type="primary"
                                            icon={<SaveOutlined />}
                                            htmlType="submit"
                                            loading={loading}
                                            style={{ width: "100%" }}
                                        >
                                            创建航班
                                        </Button>
                                    </Form.Item>
                                </Form>

                                <div style={{ marginTop: "16px" }}>
                                    <Title level={5} style={{ fontSize: "14px", marginBottom: "8px" }}>
                                        使用说明
                                    </Title>
                                    <Text type="secondary" style={{ fontSize: "12px" }}>
                                        1. 填写航班信息后点击创建<br />
                                        2. 航班文件会由后端直接写入 flight 目录<br />
                                        3. 创建后可在“航班管理”页签立即看到
                                    </Text>
                                </div>
                            </Space>
                        )
                    },
                    {
                        key: "manage",
                        label: "航班管理",
                        children: (
                            <div>
                                <div style={{ marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <Text type="secondary" style={{ fontSize: "12px" }}>
                                        管理已创建的航班文件
                                    </Text>
                                    <Button size="small" onClick={loadCreatedFlights}>刷新</Button>
                                </div>

                                {createdFlights.length === 0 ? (
                                    <div style={{ textAlign: "center", padding: "40px", color: "#999" }}>
                                        <Text type="secondary">暂无已创建的航班</Text>
                                    </div>
                                ) : (
                                    <Table
                                        columns={flightColumns}
                                        dataSource={createdFlights}
                                        rowKey={(row) => row.fileName || row.name}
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
