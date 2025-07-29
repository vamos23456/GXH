
import {Card, Space, Typography, Badge, Table} from "antd";
import {InfoCircleOutlined} from "@ant-design/icons";
import React from "react";
import {useSelector} from "react-redux";

const {Text} = Typography;

export default function Info() {
    // 从 Redux 获取航线信息
    const currentLocation = useSelector(state => state.flight.currentLocation);
    const routeFile = useSelector(state => state.flight.routeFile) || '未选择';
    const availableRoutes = useSelector(state => state.flight.availableRoutes);
    const displayRouteList = useSelector(state => state.flight.displayRouteList);

    return (
        <Card
            title={
                <Space>
                    <InfoCircleOutlined />
                    <span>航线信息</span>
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
                        当前导入的航线详细信息
                    </Text>
                </div>

                <div style={{ background: '#f5f5f5', padding: '12px', borderRadius: '6px' }}>
                    <Space direction="vertical" style={{ width: "100%" }} size="small">
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Text strong>航线名称:</Text>
                            <Text>{displayRouteList.length > 0 ? displayRouteList[0].name : '未选择'}</Text>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Text strong>起始机场:</Text>
                            <Text>{currentLocation.name}</Text>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Text strong>航点数量:</Text>
                            <Badge count={displayRouteList.length} showZero />
                        </div>
                    </Space>
                </div>

                <Table
                    columns={[
                        {
                            title: '序号',
                            dataIndex: 'index',
                            key: 'index',
                            width: 60,
                            render: (_, __, index) => index + 1
                        },
                        {
                            title: '航点名称',
                            dataIndex: 'name',
                            key: 'name',
                            ellipsis: true
                        },
                        {
                            title: '类型',
                            dataIndex: 'type',
                            key: 'type',
                            width: 80,
                            render: () => '航点'
                        }
                    ]}
                    dataSource={displayRouteList}
                    size="small"
                    pagination={{pageSize: 8, size: 'small' }}
                    scroll={{ y: 300 }}
                />
            </Space>
        </Card>
    );
}