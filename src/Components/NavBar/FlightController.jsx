
import {Card, Space, Typography, Table, Button, Tabs, message} from "antd";
import {CloudUploadOutlined, PlayCircleOutlined, PlusOutlined} from "@ant-design/icons";
import React, {useEffect, useState} from "react";
import {listFlightPlans, loadFlightPlan} from "@/util/Loader";
import {useDispatch, useSelector} from "react-redux";
import {addFlights} from "@/store/flightSlice";
import CustomFlightCreator from "./CustomFlightCreator";

const {Text} = Typography;

export default function FlightController(){
    const dispatch = useDispatch();
    const importedFlights = useSelector(state=>state.flight.flights);

    const [planList,setPlanList] = useState([]);
    const [selectedKeys,setSelectedKeys] = useState([]);
    const [selectedRows,setSelectedRows] = useState([]);

    const reloadPlanList = () => {
        listFlightPlans().then(setPlanList).catch(e=>console.warn(e));
    };

    // 加载 flight manifest
    useEffect(()=>{
        reloadPlanList();
        const onFlightsUpdated = () => reloadPlanList();
        window.addEventListener("flights-updated", onFlightsUpdated);
        return () => {
            window.removeEventListener("flights-updated", onFlightsUpdated);
        };
    },[]);

    const columns = [
        {title:'文件名',dataIndex:'name',key:'name'},
    ];

    const rowSelection = {
        selectedRowKeys:selectedKeys,
        onChange:(keys,rows)=>{setSelectedKeys(keys); setSelectedRows(rows);}
    };

    const handleImport = async ()=>{
        const flights = [];
        for(const row of selectedRows){
            try{
                const data = await loadFlightPlan(row.name);
                flights.push(data);
            }catch(e){
                console.error(e);
                message.error(`加载航班失败: ${row.name}`);
            }
        }
        if(flights.length) dispatch(addFlights(flights));
        setSelectedKeys([]);
    };

    const items = [
        {
            key: 'import',
            label: (
                <Space>
                    <CloudUploadOutlined />
                    <span>航班导入</span>
                </Space>
            ),
            children: (
                <Space direction="vertical" style={{width:'100%'}} size="middle">
                    <div>
                        <Text type="secondary" style={{fontSize:'12px'}}>选择航班计划文件并导入</Text>
                    </div>

                    <Table
                        rowSelection={rowSelection}
                        columns={columns}
                        dataSource={planList}
                        size="small"
                        pagination={false}
                        rowKey="name"
                        scroll={{y:300}}
                    />

                    <Button
                        type="primary"
                        icon={<PlayCircleOutlined/>}
                        disabled={selectedKeys.length===0}
                        onClick={handleImport}
                    >
                        导入航班
                    </Button>

                    <div style={{marginTop:'16px'}}>
                        <Text strong>已导入航班:</Text>
                        <Table
                            columns={[{title:'航班号',dataIndex:'name',key:'name'},{title:'航线',dataIndex:'route',key:'route'}]}
                            dataSource={importedFlights}
                            size="small"
                            pagination={false}
                            rowKey="name"
                            scroll={{y:200}}
                        />
                    </div>
                </Space>
            )
        },
        {
            key: 'create',
            label: (
                <Space>
                    <PlusOutlined />
                    <span>创建航班</span>
                </Space>
            ),
            children: <CustomFlightCreator />
        }
    ];

    return (
        <Card
            title={<Space><CloudUploadOutlined/><span>航班管理</span></Space>}
            style={{height:'100%',borderRadius:0,border:'none',boxShadow:'0 2px 8px rgba(0,0,0,0.1)'}}
            styles={{ body: { padding: '16px', height: 'calc(100% - 57px)', overflow: 'auto' } }}
        >
            <Tabs 
                items={items}
                defaultActiveKey="import"
                style={{ height: '100%' }}
            />
        </Card>
    )
}
