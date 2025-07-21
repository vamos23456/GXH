import {Button, Cascader, Splitter, Space, Typography, Card, Divider, Table, Select, Switch, Badge, Tooltip} from "antd";
import {EnvironmentOutlined, SearchOutlined, ImportOutlined, SettingOutlined, BellOutlined, UserOutlined, GlobalOutlined, SyncOutlined, PlayCircleOutlined, InfoCircleOutlined} from "@ant-design/icons";
import {useState} from "react";
import {useAirportOptions} from "../../store/airportsSlice";
import {loadAirportPrograms, loadFlightRoute} from "../../util/Loader";
import {flyTo} from "../../store/cameraMovingSlice";
import {loadData} from "../../store/flightSlice";
import {useDispatch} from "react-redux";

const {Title, Text} = Typography;

export default function HeaderBar({ onSidebarModeChange }){
    const [routeFile, setRouteFile] = useState("");
    const highlightStyle = { background: '#e6f4ff' };
    const [selectedCell, setSelectedCell] = useState(null);
    const [realTimeMode, setRealTimeMode] = useState(false); // 新功能：实时模式
    const [weatherEnabled, setWeatherEnabled] = useState(true); // 新功能：天气显示
    const [language, setLanguage] = useState('zh'); // 新功能：语言切换
    const [activeMode, setActiveMode] = useState('search'); // 新增：当前激活的模式
    const airportOptions = useAirportOptions();
    const dispatch = useDispatch();
    
    // 新增：模式切换处理
    const handleModeChange = (mode) => {
        setActiveMode(mode);
        onSidebarModeChange(mode);
    };
    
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
                    onClick: () => {
                        setRouteFile(record.name)
                        setSelectedCell(cellKey);
                    },
                    style: cellKey === selectedCell ? highlightStyle : {cursor: 'pointer'}
                }
            }
        }
    ]
    
    const filter = (inputValue, path) =>
        path.some(option => option.label.toLowerCase().indexOf(inputValue.toLowerCase()) > -1);
    
    const cascaderChange = value => {
        const [selected] = airportOptions.filter(o => o.value === value?.[0]);
        if (selected && selected.position) {
            setLocation({
                name: selected.value,
                lon: selected.position.lon,
                lat: selected.position.lat,
                height: 10000,
            });
            loadAirportPrograms(selected.value).then(r => setTargetAirportList(r)).catch(e =>{
                console.log(e)
            })
        }
    };
    
    const [location, setLocation] = useState({name:'beijing',lon:116.407526,lat:39.904030, height:3000})
    const [targetAirportList, setTargetAirportList] = useState([]);
    
    const locateAirport = ()=>{
        dispatch(flyTo({lon:location.lon,lat:location.lat,height:location.height}));
    }
    
    const importFlightRoute = ()=>{
        loadFlightRoute(location.name, routeFile).then(route =>{
            console.log("load successfully")
            console.log(route);
            dispatch(loadData(route))
            dispatch(flyTo({lon:location.lon,lat:location.lat,height:100000}))
        }).catch(e=>{
            console.log(`${process.env.PUBLIC_URL || ""}/data/${location.name}/${routeFile}`)
            console.log(e);
        })
    }
    
    // 新功能：刷新数据
    const refreshData = () => {
        if (location.name) {
            loadAirportPrograms(location.name).then(r => setTargetAirportList(r)).catch(e => console.log(e))
        }
    }
    
    return (
        <Card 
            style={{ 
                height: "100%",
                width:"100%",
                borderRadius: 0,
                border: 'none',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)' 
            }}
            bodyStyle={{ padding: '12px 16px', height: '100%' }}
        >
            <div style={{ 
                display: 'flex', 
                height: '100%', 
                gap: '20px',
                alignItems: 'stretch'
            }}>
                {/* 功能导航区域 - 固定宽度 */}
                <div style={{ 
                    width: '240px', 
                    display: 'flex', 
                    flexDirection: 'column',
                    gap: '12px'
                }}>
                    <div>
                        <Title level={5} style={{ margin: 0, color: '#1890ff', fontSize: '14px' }}>
                            <SettingOutlined /> 功能导航
                        </Title>
                        <Text type="secondary" style={{ fontSize: '11px' }}>
                            选择功能面板
                        </Text>
                    </div>
                    
                    {/* 第一行：机场搜索 + 航线选择 */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <Button 
                            type={activeMode === 'search' ? 'primary' : 'default'}
                            icon={<SearchOutlined />}
                            onClick={() => handleModeChange('search')}
                            style={{ 
                                flex: 1, 
                                fontSize: '12px',
                                height: '36px'
                            }}
                            size="small"
                        >
                            机场搜索
                        </Button>
                        
                        <Button 
                            type={activeMode === 'route' ? 'primary' : 'default'}
                            icon={<ImportOutlined />}
                            onClick={() => handleModeChange('route')}
                            style={{ 
                                flex: 1, 
                                fontSize: '12px',
                                height: '36px'
                            }}
                            size="small"
                        >
                            航线选择
                        </Button>
                    </div>
                    
                    {/* 第二行：航线信息 + 飞行控制 */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <Button 
                            type={activeMode === 'info' ? 'primary' : 'default'}
                            icon={<InfoCircleOutlined />}
                            onClick={() => handleModeChange('info')}
                            style={{ 
                                flex: 1, 
                                fontSize: '12px',
                                height: '36px'
                            }}
                            size="small"
                        >
                            航线信息
                        </Button>
                        
                        <Button 
                            type={activeMode === 'control' ? 'primary' : 'default'}
                            icon={<PlayCircleOutlined />}
                            onClick={() => handleModeChange('control')}
                            style={{ 
                                flex: 1, 
                                fontSize: '12px',
                                height: '36px'
                            }}
                            size="small"
                        >
                            飞行控制
                        </Button>
                    </div>
                </div>
                
                {/* 分隔线 */}
                <Divider type="vertical" style={{ height: '100%', margin: 0 }} />
                
                {/* 系统设置区域 - 固定宽度 */}
                <div style={{ 
                    width: '280px', 
                    display: 'flex', 
                    flexDirection: 'column',
                    gap: '12px'
                }}>
                    <div>
                        <Title level={5} style={{ margin: 0, color: '#722ed1', fontSize: '14px' }}>
                            <SettingOutlined /> 系统设置
                        </Title>
                        <Text type="secondary" style={{ fontSize: '11px' }}>
                            配置系统参数
                        </Text>
                    </div>
                    
                    <div style={{ 
                        display: 'grid', 
                        gridTemplateColumns: '1fr 1fr', 
                        gap: '12px 16px',
                        alignItems: 'center'
                    }}>

                        

                        

                        
                        <div style={{ display: 'flex', justifyContent: 'center' }}>
                            <Tooltip title="刷新数据">
                                <Button 
                                    icon={<SyncOutlined />}
                                    onClick={refreshData}
                                    size="small"
                                    style={{ fontSize: '11px' }}
                                >
                                    刷新
                                </Button>
                            </Tooltip>
                        </div>
                    </div>
                </div>
                
                {/* 分隔线 */}
                <Divider type="vertical" style={{ height: '100%', margin: 0 }} />
                
                {/* 预留区域 - 供后续扩展使用 */}
                <div style={{ 
                    flex: 1, 
                    display: 'flex', 
                    flexDirection: 'column',
                    gap: '12px',
                    minWidth: '200px',
                    padding: '8px',

                    alignItems: 'center',
                    justifyContent: 'center'
                }}>

                </div>
            </div>
        </Card>
    )
}