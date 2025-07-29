
import {Button, Card, Space, Divider, Typography, Slider, Flex, Select, Switch} from "antd";
import {PlayCircleOutlined, PauseCircleOutlined, ReloadOutlined, AimOutlined, EyeOutlined, PictureOutlined} from "@ant-design/icons";
import React from "react";
import {useDispatch, useSelector} from "react-redux";
import {setFlightSpeed, startFlight, resetPlane, showRoute, toggleNoise, toggleWall} from "@/store/flightSlice";
import {setTrackedFlight, setViewLocked} from "@/store/cameraMovingSlice";

const {Text} = Typography;

export default function Control() {
    const dispatch = useDispatch();
    
    // 从 Redux 获取状态
    //控制相机飞机是否起飞
    const shouldFly = useSelector(state=>state.flight.flightStart);
    const importedFlights = useSelector(state=>state.flight.flights);
    const trackedName = useSelector(state=>state.camera.trackedFlightName);
    const viewLocked = useSelector(state=>state.camera.viewLocked);
    //航路是否展示
    const routeShown = useSelector(state => state.flight.showRoute);
    const flightSpeed = useSelector(state => state.flight.flightSpeed);
    const noiseVisible = useSelector(state=>state.flight.noiseVisible);
    const wallVisible = useSelector(state=>state.flight.wallVisible);

    const startSimulation = () => {
        dispatch(startFlight());
    };

    const handleSpeedChange = (value) => {
        dispatch(setFlightSpeed(value));
    };

    const handleTrackPlane = () => {
        dispatch(trackPlane());
    };

    const handleResetPlane = () => {
        dispatch(resetPlane());
    };

    const handleShowRoute = () => {
        dispatch(showRoute());
    };

    return (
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
            styles={{ body: { padding: '16px', height: 'calc(100% - 57px)' } }}
        >
            <Space direction="vertical" style={{width: "100%"}} size="large">
                <div>
                    <Text type="secondary" style={{fontSize: '12px', display: 'block', marginBottom: '12px'}}>
                        调整模拟飞行的速度倍率
                    </Text>
                    <Slider
                        value={flightSpeed}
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

                        <Select
                            placeholder="选择跟踪航班"
                            value={trackedName || undefined}
                            onChange={(value)=>dispatch(setTrackedFlight(value))}
                            allowClear
                            style={{width:"100%"}}
                            options={importedFlights.map(f=>({value:f.name,label:`跟踪 ${f.name}`}))}
                            suffixIcon={<AimOutlined/>}
                        />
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
                        
                        <Button
                            onClick={(e) => {
                                dispatch(showRoute())
                            }}
                            size="middle"
                        >
                            {routeShown ? '关闭' : '开启'}航线
                        </Button>
                    </Flex>
                    <Flex gap="middle" align="center">
                        <span style={{fontSize:'12px'}}>噪音可视化</span>
                        <Switch checked={noiseVisible} onChange={()=>dispatch(toggleNoise())}/>
                    </Flex>
                    <Flex gap="middle" align="center">
                        <PictureOutlined style={{fontSize:'12px'}}/>
                        <span style={{fontSize:'12px'}}>航迹墙</span>
                        <Switch checked={wallVisible} onChange={()=>dispatch(toggleWall())}/>
                    </Flex>
                    <Flex gap="middle" align="center">
                        <EyeOutlined style={{fontSize:'12px'}}/>
                        <span style={{fontSize:'12px', color: !trackedName ? '#999' : 'inherit'}}>
                            视角锁定
                        </span>
                        <Switch 
                            checked={viewLocked} 
                            disabled={!trackedName} // 仅在跟踪航班时可用
                            onChange={(checked)=>dispatch(setViewLocked(checked))}
                        />
                    </Flex>
                    {!trackedName && (
                        <Text type="secondary" style={{fontSize:'10px', marginTop:'-8px'}}>
                            需要先跟踪航班才能启用视角锁定
                        </Text>
                    )}
                    {trackedName && viewLocked && (
                        <Text type="success" style={{fontSize:'10px', marginTop:'-8px'}}>
                            相机视角已锁定至飞行方向
                        </Text>
                    )}
                </Space>

                <Divider/>
            </Space>
        </Card>
    );
}