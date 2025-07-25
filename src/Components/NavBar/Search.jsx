import {Button, Cascader, Space, Card, Typography} from "antd";
import {EnvironmentOutlined, SearchOutlined} from "@ant-design/icons";
import React, {useState} from "react";
import {loadAirportPrograms} from "@/util/Loader";
import {useAirportOptions} from "@/store/airportsSlice";
import {flyTo} from "@/store/cameraMovingSlice";
import {setActiveMode, setCurrentLocation, setAvailableRoutes} from "@/store/flightSlice";
import {useDispatch} from "react-redux";

const {Text} = Typography;

export default function Search() {
    const dispatch = useDispatch();
    const airportOptions = useAirportOptions();
    const [location, setLocation] = useState({
        name: 'beijing',
        lon: 116.407526,
        lat: 39.904030,
        height: 3000
    });
    const [targetAirportList, setTargetAirportList] = useState([]);

    const locateAirport = () => {
        dispatch(flyTo({
            lon: location.lon,
            lat: location.lat,
            height: location.height
        }));
        dispatch(setActiveMode('route'));
    };

    const cascaderChange = value => {
        const [selected] = airportOptions.filter(o => o.value === value?.[0]);
        if (selected && selected.position) {
            const newLocation = {
                name: selected.value,
                lon: selected.position.lon,
                lat: selected.position.lat,
                height: 10000,
            };
            setLocation(newLocation);
            // 同时更新 Redux 中的位置
            dispatch(setCurrentLocation(newLocation));

            loadAirportPrograms(selected.value)
                .then(r => {
                    setTargetAirportList(r);
                    // 同时更新 Redux 中的可用航线
                    dispatch(setAvailableRoutes(r));
                })
                .catch(e => console.log(e));
        }
    };

    const filter = (inputValue, path) =>
        path.some(option => option.label.toLowerCase().indexOf(inputValue.toLowerCase()) > -1);

    return (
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
}
