import {Button, Space, Card, Typography, Table} from "antd";
import {ImportOutlined, SyncOutlined} from "@ant-design/icons";
import React, {useMemo} from "react";
import {loadFlightRoute, loadAirportPrograms} from "@/util/Loader";
import {loadRouteData, setActiveMode, setRouteFile, setAvailableRoutes, setDisplayRouteList} from "@/store/flightSlice";
import {flyTo} from "@/store/cameraMovingSlice";
import {useDispatch, useSelector} from "react-redux";

const {Text} = Typography;

export default function Route() {
    const dispatch = useDispatch();

    // 从 Redux 获取状态
    const location = useSelector(state => state.flight.currentLocation) || {
        name: 'beijing',
        lon: 116.407526,
        lat: 39.904030,
        height: 3000
    };
    const targetAirportList = useSelector(state => state.flight.availableRoutes);
    const displayRouteList = useSelector(state => state.flight.displayRouteList);

    const selectedRowKeys = useMemo(() => displayRouteList.map(r => r.key), [displayRouteList]);

    const rowSelection={
        selectedRowKeys,
        onChange: (newSelectedRowKeys, selectedRows) => {
            dispatch(setDisplayRouteList(selectedRows));
        },
        onSelect: () => {},
        onSelectAll: () => {},
    }

    const refreshData = () => {
        if (location.name) {
            loadAirportPrograms(location.name)
                .then(r => {
                    dispatch(setAvailableRoutes(r));
                })
                .catch(()=>{})
        }
    };
    
    //给Table展示所有文件用的
    const airportColumns = [
        {
            title: "Name",
            dataIndex: 'name',
            key:'name',
            render:(value) =>{
                return <a>{value}</a>
            }
        }
    ]
    
    // 点击时将当前已选行写回 redux（实际上已同步，可保留）
    const showFlights = () => {
        // 加载选中的航线数据到 Redux
        displayRouteList.forEach((selectedRoute) => {
            loadFlightRoute(location.name, selectedRoute.name).then(route => {
                dispatch(loadRouteData({name: selectedRoute.name, route: route}));
            }).catch(e => {
                console.error('加载航线失败:', selectedRoute.name, e);
            });
        });
    }
    
    return (
        <Card
            title={
                <Space>
                    <ImportOutlined />
                    <span>航线选择</span>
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
                        选择可用的航线文件进行导入
                    </Text>
                </div>

                <Table
                    rowSelection={rowSelection}
                    columns={airportColumns}
                    dataSource={targetAirportList}
                    size="small"
                    pagination={false}
                    scroll={{ y: 400 }}
                    style={{ marginBottom: '16px' }}
                />

                <Space style={{ width: "100%" }}>
                    <Button
                        type="primary"
                        icon={<ImportOutlined />}
                        onClick={showFlights}
                        disabled={selectedRowKeys.length===0}
                        style={{ flex: 1 }}
                    >
                      显示航线
                    </Button>
                    <Button
                        icon={<SyncOutlined />}
                        onClick={refreshData}
                        title="刷新航线列表"
                    >
                        刷新
                    </Button>
                </Space>
            </Space>
        </Card>
    );
}
