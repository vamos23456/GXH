import {Button, message, Cascader, Splitter, List, Table, Slider} from "antd";
import {useDispatch, useSelector} from "react-redux";
import {flyTo,} from "../../store/cameraMovingSlice";
import { useState } from "react";
import { useAirportOptions } from "../../store/airportsSlice";
import {loadAirportPrograms, loadFlightRoute} from "../../util/Loader";
import {loadData, setFlightSpeed, startFlight, resetPlane, showRoute} from "../../store/flightSlice";
import {trackPlane} from "../../store/cameraMovingSlice";

const highlightStyle = { background: '#e6f4ff' };

export default function SideBar(){
    const dispatch = useDispatch();
    const [messageApi, contextHolder] = message.useMessage();
    const shouldFly = useSelector(state=>state.flight.flightStart);
    const [location, setLocation] = useState({name:'beijing',lon:116.407526,lat:39.904030, height:3000})
    const [targetAirportList, setTargetAirportList] = useState([]);
    const [routeFile, setRouteFile] = useState("");
    const [selectedCell, setSelectedCell] = useState(null);
    const trackedPlane = useSelector(state=>state.camera.trackedPlane)
    const routeShown = useSelector(state=>state.flight.showRoute)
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
    const locateAirport = ()=>{
       // messageApi.info("Locating Airport");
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

    const startSimulation = () =>{
        dispatch(startFlight())
    }

    // Load airports once per render. This is the correct place to call the hook.
    const airportOptions = useAirportOptions();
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
            loadAirportPrograms(selected.value).then(r => setTargetAirportList(r)).catch(e =>{
                console.log(e)
            })
        }

    };

    return (
        <>
            {contextHolder}
                    <Splitter layout="vertical" style={{height:"100%"}}>
                        <Splitter.Panel style={{flex:1}}>
                            <Cascader
                                options={airportOptions}
                                onChange={cascaderChange}
                                displayRender={labels => labels[labels.length - 1]}
                                style={{ width: "100%"}}
                            />
                            <Button onClick={locateAirport}>定位机场</Button>
                        </Splitter.Panel>

                        <Splitter.Panel style={{flex:1}}>
                            <Table
                                columns={airportColumns}
                                dataSource={targetAirportList}
                            />
                            <Button onClick={importFlightRoute}>导入文件</Button>
                        </Splitter.Panel>
                        <Splitter.Panel style={{flex:1}}>
                            <Button onClick={startSimulation}>{shouldFly?'停止':"开始"}模拟</Button>
                            <Button onClick={(e)=>{
                                dispatch(trackPlane())
                            }}>{trackedPlane?'停止':'开始'}追踪</Button>
                            <Button onClick={(e)=>{
                                dispatch(resetPlane())
                            }}>重置</Button>
                            <Slider defaultValue={30} onChange={value=>{
                                dispatch(setFlightSpeed(value))
                            }}/>
                            <Button onClick={(e)=>{
                                dispatch(showRoute())
                            }}>{routeShown?'关闭':'开启'}航线</Button>
                        </Splitter.Panel>
                    </Splitter>



        </>
    );
}
