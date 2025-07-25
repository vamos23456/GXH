import {Button, Space, Card, Typography, Table} from "antd";
import {ImportOutlined, SyncOutlined} from "@ant-design/icons";
import React, {useState} from "react";
import {loadFlightRoute, loadAirportPrograms} from "@/util/Loader";
import {loadData, setActiveMode, setRouteFile, setAvailableRoutes, setDisplayRouteList} from "@/store/flightSlice";
import {flyTo} from "@/store/cameraMovingSlice";
import {useDispatch, useSelector} from "react-redux";

const {Text} = Typography;
const highlightStyle = { background: '#e6f4ff' };
//航线文件(TODO:更新为列表,方便选择和同时加载多个routefile
const [selectedRouteFile, setSelectedRouteFile] = useState([]);
export default function Route() {
    const dispatch = useDispatch();
    //选中单元格
    const [selectedCell, setSelectedCell] = useState(null);
    // 从 Redux 获取状态
    const location = useSelector(state => state.flight.currentLocation) || {
        name: 'beijing',
        lon: 116.407526,
        lat: 39.904030,
        height: 3000
    };
    const routeFile = useSelector(state => state.flight.routeFile);
    const targetAirportList = useSelector(state => state.flight.availableRoutes);
//选择列表选择的keys
    const [selectedKeys, setSelectedKeys] = useState([]);

    const rowSelection={
        selectedRowKeys:selectedKeys,
        onChange: (newSelectedRowKeys, selectedRows) => {
            setSelectedKeys(newSelectedRowKeys)
            setSelectedRouteFile(selectedRows);
        },
        onSelect: (record, selected, selectedRows) => {
            console.log(record, selected, selectedRows);
        },
        onSelectAll: (selected, selectedRows, changeRows) => {
            console.log(selected, selectedRows, changeRows);
        },
    }


    const importFlightRoute = () => {
        loadFlightRoute(location.name, routeFile).then(route => {
            console.log("load successfully");
            console.log(route);
            dispatch(loadData(route));
            dispatch(flyTo({
                lon: location.lon,
                lat: location.lat,
                height: 100000
            }));
            dispatch(setActiveMode('control'));
        }).catch(e => {
            console.log(`${process.env.PUBLIC_URL || ""}/data/airports/${location.name}/route/${routeFile}`);
            console.log(e);
        });
    };

    const refreshData = () => {
        if (location.name) {
            loadAirportPrograms(location.name)
                .then(r => {
                    dispatch(setAvailableRoutes(r));
                })
                .catch(e => console.log(e));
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
            },
            onCell: record => {
                const cellKey = `${record.key}-name`;
                return {
                    // onClick: () => {
                    //     //setRouteFile(record.name)
                    //     setSelectedCell(cellKey);
                    // },
                    style: cellKey === selectedCell ? highlightStyle : {cursor: 'pointer'}

                }

            }
        }
    ]
    const showFlights=()=>{
        const send = [];
        selectedRouteFile.forEach(value => {
            send.push(value);
        })
        dispatch(setDisplayRouteList(send));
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
            bodyStyle={{ padding: '16px', height: 'calc(100% - 57px)', overflow: 'auto' }}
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
                        disabled={!selectedRouteFile}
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