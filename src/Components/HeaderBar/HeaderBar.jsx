import {Button, Cascader, Splitter, Space, Typography, Card, Divider, Table, Select, Switch, Badge, Tooltip} from "antd";
import {EnvironmentOutlined, SearchOutlined, ImportOutlined, SettingOutlined, BellOutlined, UserOutlined, GlobalOutlined, SyncOutlined, PlayCircleOutlined, InfoCircleOutlined} from "@ant-design/icons";
import {useState} from "react";
import {useAirportOptions} from "../../store/airportsSlice";
import {loadAirportPrograms, loadFlightRoute} from "../../util/Loader";

import {useDispatch} from "react-redux";

const {Title, Text} = Typography;

export default function HeaderBar(){
    const [routeFile, setRouteFile] = useState("");
    const highlightStyle = { background: '#e6f4ff' };
    const [selectedCell, setSelectedCell] = useState(null);
    const airportOptions = useAirportOptions();
    const dispatch = useDispatch();
    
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
                {/* 系统设置区域 */}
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
                
                {/* 预留区域 */}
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