
import {Button, Card, Space, Divider, Typography, Slider, Flex} from "antd";
import {PlayCircleOutlined, PauseCircleOutlined, EyeOutlined, ReloadOutlined} from "@ant-design/icons";
import React from "react";
import {useDispatch, useSelector} from "react-redux";
import {setFlightSpeed, startFlight, resetPlane, showRoute} from "@/store/flightSlice";
import {trackPlane} from "@/store/cameraMovingSlice";

const {Text} = Typography;

export default function Control() {
    const dispatch = useDispatch();
    
    // 从 Redux 获取状态
    //控制相机飞机是否起飞
    const shouldFly = useSelector(state=>state.flight.flightStart);
    //飞机是否被跟踪
    const trackedPlane = useSelector(state=>state.camera.trackedPlane);
    //航路是否展示
    const routeShown = useSelector(state => state.flight.showRoute);
    const flightSpeed = useSelector(state => state.flight.flightSpeed);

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
            bodyStyle={{ padding: '16px', height: 'calc(100% - 57px)' }}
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
                        
                        <Button
                            onClick={(e) => {
                                dispatch(showRoute())
                            }}
                            size="middle"
                        >
                            {routeShown ? '关闭' : '开启'}航线
                        </Button>
                    </Flex>
                </Space>

                <Divider/>
            </Space>
        </Card>
    );
}