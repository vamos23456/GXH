import {
    message
} from "antd";
import {useDispatch, useSelector} from "react-redux";
import {flyTo,} from "../../store/cameraMovingSlice";
import { useState } from "react";
import { useAirportOptions } from "../../store/airportsSlice";
import {loadAirportPrograms, loadFlightRoute} from "../../util/Loader";
import {
    loadRouteData,
    setFlightSpeed,
    startFlight,
    resetPlane,
    showRoute,
    setDisplayRouteList
} from "../../store/flightSlice";
import {trackPlane} from "../../store/cameraMovingSlice";
import {EnvironmentOutlined, SearchOutlined,ImportOutlined,ThunderboltOutlined,PlayCircleOutlined,ReloadOutlined,PauseCircleOutlined,EyeOutlined, InfoCircleOutlined, SyncOutlined } from "@ant-design/icons";



const highlightStyle = { background: '#e6f4ff' };
import {useSelector} from "react-redux";
import Search from "../NavBar/Search";
import Route from "../NavBar/Route";
import Info from "../NavBar/Info";
import Control from "../NavBar/Control";

const { Text,Title } = Typography;

export default function SideBar({ mode = 'search' ,onModeChange}){
    const dispatch = useDispatch();

    //控制相机飞机是否起飞
    const shouldFly = useSelector(state=>state.flight.flightStart);

    //设置相机指向
    const [location, setLocation] = useState({name:'beijing',lon:116.407526,lat:39.904030, height:3000})

    //设置目标机场获得的航线列表
    const [targetAirportRouteList, setTargetAirportRouteList] = useState([]);

    //航线文件(TODO:更新为列表,方便选择和同时加载多个routefile
    const [selectedRouteFile, setSelectedRouteFile] = useState([]);

    //选中单元格
    const [selectedCell, setSelectedCell] = useState(null);

    //飞机是否被跟踪
    const trackedPlane = useSelector(state=>state.camera.trackedPlane);

    //航路是否展示
    const routeShown = useSelector(state=>state.flight.showRoute);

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

    //定位机场
    const locateAirport = ()=>{
       // messageApi.info("Locating Airport");

        dispatch(flyTo({lon:location.lon,lat:location.lat,height:location.height}));
        importFlightRoute();
        // if (onModeChange) {
        //     onModeChange('route');
        // }
    }

    //加载所选机场所有的航线
    const importFlightRoute = ()=>{
        targetAirportRouteList.forEach((value,index)=>{
            loadFlightRoute(location.name, value.name).then(route =>{
                dispatch(loadRouteData({name:value.name,route:route}))
                // if (onModeChange) {
                //     onModeChange('control');
                // }
            }).catch(e=>{
               // console.log(`${process.env.PUBLIC_URL || ""}/data/${location.name}/${routeFile}`)
                console.log(e);
            })
        })
        dispatch(flyTo({lon:location.lon,lat:location.lat,height:100000}))
    }

    const showFlights=()=>{
        const send = [];
        selectedRouteFile.forEach(value => {
            send.push(value);
        })
        dispatch(setDisplayRouteList(send));
    }

    //开始模拟飞行
    const startSimulation = () =>{
        dispatch(startFlight())
    }

    // Load airports once per render. This is the correct place to call the hook.
    const airportOptions = useAirportOptions();

    //当选择改变时候
    const cascaderChange = value => {
        // Find the selected airport details from the `airportOptions` list.
        const [selected] = airportOptions.filter(o => o.value === value?.[0]);
        if (selected && selected.position) {
            setLocation({
                name: selected.value,
                lon: selected.position.lon,
                lat: selected.position.lat,
                height: 10000,
            });
            loadAirportPrograms(selected.value).then(r => setTargetAirportRouteList(r)).catch(e =>{
                console.log(e)
            })
        }

    };

    const filter = (inputValue, path) =>
        path.some(option => option.label.toLowerCase().indexOf(inputValue.toLowerCase()) > -1);

    //刷新
    const refreshData = () => {
        if (location.name) {
            loadAirportPrograms(location.name).then(r =>
                setTargetAirportRouteList(r)
            ).catch(e => console.log(e))
        }
    }

    // 机场搜索面板
    const renderSearchPanel = () => (
        <Card
            title={
                <Space>
                    <SearchOutlined />
                    <span>机场搜索</span>
                </Space>
            }
            style={{
                height: "100%",
                borderRadius: 0,
                border: 'none',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)'
            }}
            bodyStyle={{ padding: '16px', height: 'calc(100% - 57px)' }}
        >
            <Space direction="vertical" style={{ width: "100%" }} size="large">
                <div>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                        选择目标机场进行定位和航线加载
                    </Text>
                </div>

                <Cascader
                    options={airportOptions}
                    onChange={cascaderChange}
                    showSearch={{ filter }}
                    displayRender={labels => labels[labels.length - 1]}
                    placeholder="请选择机场"
                    style={{ width: "100%" }}
                    size="large"
                />

                <Button
                    type="primary"
                    icon={<EnvironmentOutlined />}
                    onClick={locateAirport}
                    size="large"
                    style={{ width: "100%" }}
                >
                    定位机场
                </Button>



                <div style={{ background: '#f5f5f5', padding: '12px', borderRadius: '6px' }}>
                    <Space direction="vertical" style={{ width: "100%" }} size="small">
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Text strong>当前位置:</Text>
                            <Text>{location.name}</Text>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Text strong>经度:</Text>
                            <Text>{location.lon.toFixed(6)}</Text>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Text strong>纬度:</Text>
                            <Text>{location.lat.toFixed(6)}</Text>
                        </div>
                    </Space>
                </div>
            </Space>
        </Card>
    );

    // 航线选择面板
    const renderRoutePanel = () => (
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
                    dataSource={targetAirportRouteList}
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

    // 航线信息面板
    const renderInfoPanel = () => (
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
            bodyStyle={{ padding: '16px', height: 'calc(100% - 57px)', overflow: 'auto' }}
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
                            {/*<Text>{routeFile || '未选择'}</Text>*/}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Text strong>起始机场:</Text>
                            <Text>{location.name}</Text>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Text strong>航点数量:</Text>
                            <Badge count={targetAirportRouteList.length} showZero />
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
                    dataSource={targetAirportRouteList}
                    size="small"
                    pagination={{ pageSize: 8, size: 'small' }}
                    scroll={{ y: 300 }}
                />
            </Space>
        </Card>
    );

    // 飞行控制面板
    const renderControlPanel = () => (
        <Card
            title={
                <Space>
                    <PlayCircleOutlined />
                    <span>飞行控制</span>
                </Space>
            }
            style={{
                height: "100%",
                borderRadius: 0,
                border: 'none',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)'
            }}
            bodyStyle={{ padding: '16px', height: 'calc(100% - 57px)' }}
        >
            <Space direction="vertical" style={{width: "100%"}} size="large">
                <div>
                    <Text type="secondary" style={{fontSize: '12px', display: 'block', marginBottom: '12px'}}>
                        调整模拟飞行的速度倍率
                    </Text>
                    <Slider
                        defaultValue={1}
                        min={1}
                        max={100}
                        marks={{
                            1: '1x',
                            50: '50x',
                            100: '100x'
                        }}
                        onChange={value => {
                            dispatch(setFlightSpeed(value))
                        }}
                        style={{width: "90%"}}
                    />
                </div>
                <div>
                    <Text type="secondary" style={{fontSize: '12px'}}>
                        控制飞行模拟和相机追踪
                    </Text>
                </div>

                <Space direction="vertical" style={{width: "100%"}} size="middle">
                    <Flex gap="middle">
                        <Button
                            type={shouldFly ? "danger" : "primary"}
                            icon={shouldFly ? <PauseCircleOutlined/> : <PlayCircleOutlined/>}
                            onClick={startSimulation}
                            size="large"
                            style={{width: "100%"}}
                        >
                            {shouldFly ? '停止模拟' : "开始模拟"}
                        </Button>

                        <Button
                            type={trackedPlane ? "default" : "primary"}
                            icon={<EyeOutlined/>}
                            onClick={(e) => {
                                dispatch(trackPlane())
                            }}
                            size="large"
                            style={{width: "100%"}}
                        >
                            {trackedPlane ? '停止追踪' : '开始追踪'}
                        </Button>
                    </Flex>
                    <Flex gap="middle">
                    <Button
                        icon={<ReloadOutlined/>}
                        onClick={(e) => {
                            dispatch(resetPlane())
                        }}
                        size="middle"

                    >
                        重置飞机
                    </Button>
                        <Button onClick={(e)=>{
                            dispatch(showRoute())
                        }}
                        size="middle">{routeShown?'关闭':'开启'}航线</Button>
                    </Flex>
                </Space>

                <Divider/>


            </Space>
        </Card>
    );
export default function SideBar({ mode = 'search' }) {
    const [messageApi, contextHolder] = message.useMessage();

    //航班管理面板
    const renderFlightControlPanel = () => (
        <>

        </>
    )
    const renderContent = () => {
        switch (mode) {
            case 'search':
                return <Search />;
            case 'route':
                return <Route />;
            case 'info':
                return <Info />;
            case 'control':
                return <Control />;
            case 'flights':
                return
            default:
                return <Search />;
        }
    };

    return (
        <>
            {/*{contextHolder}*/}
            {renderContent()}
        </>
    );
}
