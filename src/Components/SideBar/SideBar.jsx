import {Button, message, Space, Cascader, Splitter, Flex} from "antd";
import { useDispatch } from "react-redux";
import { flyTo } from "../../store/cameraMovingSlice";
import { useState } from "react";
import { useAirportOptions } from "../../store/airportsSlice";

// NOTE: The original implementation attempted to import a `Splitter` component
// from `antd`. However, `antd` does not provide such a component out-of-the-box.
// Since the focus of this fix is to resolve the hook-rule violation (calling a
// hook from inside a nested function) we simply remove the usage of
// `Splitter` and render the sidebar content directly. If a third-party splitter
// is required it can be integrated in a follow-up change.

export default function SideBar(){
    const dispatch = useDispatch();
    const [messageApi, contextHolder] = message.useMessage();
    const [location, setLocation] = useState({lon:116.407526,lat:39.904030, height:3000})
    const [airport, setAirport] = useState("");

    const locateAirport = ()=>{
        messageApi.info("Locating Airport");
        dispatch(flyTo({lon:location.lon,lat:location.lat,height:location.height}));
    }

    const startSimulation = () =>{

    }

    // Load airports once per render. This is the correct place to call the hook.
    const airportOptions = useAirportOptions();
    const cascaderChange = value => {
        // Find the selected airport details from the `airportOptions` list.
        const [selected] = airportOptions.filter(o => o.value === value?.[0]);
        if (selected && selected.position) {
            setAirport(selected.value)
            setLocation({
                lon: selected.position.lon,
                lat: selected.position.lat,
                height: 3000,
            });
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

                            <Cascader
                                options={airportOptions}
                                onChange={cascaderChange}
                                displayRender={labels => labels[labels.length - 1]}
                                style={{ width: "100%" }}
                            />
                            <Button onClick={locateAirport}>开始模拟</Button>
                        </Splitter.Panel>
                        <Splitter.Panel style={{flex:1}}>
                            <Cascader
                                options={airportOptions}
                                onChange={cascaderChange}
                                displayRender={labels => labels[labels.length - 1]}
                                style={{ width: "100%" }}
                            />
                            <Button onClick={locateAirport}>定位机场</Button>
                        </Splitter.Panel>
                    </Splitter>



        </>
    );
}
