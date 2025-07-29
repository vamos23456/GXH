import { Button, Tooltip } from "antd";
import {SearchOutlined, ImportOutlined, InfoCircleOutlined, PlayCircleOutlined, MenuOutlined, CloudUploadOutlined, ThunderboltOutlined} from "@ant-design/icons";
import {SearchOutlined, ImportOutlined, InfoCircleOutlined, PlayCircleOutlined, MenuOutlined, CloudUploadOutlined, EnvironmentOutlined} from "@ant-design/icons";
import {useDispatch, useSelector} from "react-redux";
import {setActiveMode} from "../../store/flightSlice";

export default function NavBar({ onModeChange, expanded, onToggleExpand }) {
    const dispatch = useDispatch();
    const activeMode = useSelector(state => state.flight.activeMode);
    
    const handleModeChange = (mode) => {
        dispatch(setActiveMode(mode));
        if (onModeChange) {
            onModeChange(mode);
        }
    };
    
    const menuItems = [
        { key: 'search', icon: <SearchOutlined />, title: '机场搜索' },
        { key: 'route', icon: <ImportOutlined />, title: '航线选择' },
        { key: 'custom', icon: <EnvironmentOutlined />, title: '自定义航线' },
        { key: 'flights', icon: <CloudUploadOutlined />, title: '航班导入' },
        { key: 'info', icon: <InfoCircleOutlined />, title: '航线信息' },
        { key: 'control', icon: <PlayCircleOutlined />, title: '飞行控制' },
        { key: 'performance', icon: <ThunderboltOutlined />, title: '性能设置' }
    ];

    return (
        <>
            {/* 展开/收起按钮 */}
            <Button
                icon={<MenuOutlined />}
                onClick={onToggleExpand}
                style={{
                    width: '40px',
                    height: '40px',
                    marginBottom: '2px',
                    marginRight:'5px',
                }}
                shape="circle"
            />

            {/* 功能按钮 */}
            {menuItems.map(item => (
                <div key={item.key} style={{ width: '100%', paddingLeft: expanded ? '10px' : '0' }}>
                    {expanded ? (
                        <Button
                            type={activeMode === item.key ? 'primary' : 'default'}
                            icon={item.icon}
                            onClick={() => handleModeChange(item.key)}
                            style={{
                                width: '180px',
                                height: '40px',
                                textAlign: 'left',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px'
                            }}
                        >
                            {item.title}
                        </Button>
                    ) : (
                        <Tooltip title={item.title} placement="right">
                            <Button
                                type={activeMode === item.key ? 'primary' : 'default'}
                                icon={item.icon}
                                onClick={() => handleModeChange(item.key)}
                                style={{
                                    width: '40px',
                                    height: '40px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    marginLeft:'7px'
                                }}
                                shape="circle"
                            />
                        </Tooltip>
                    )}
                </div>
            ))}
        </>
    );
}