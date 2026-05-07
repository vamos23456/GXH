import { Button, Tooltip } from "antd";
import {SearchOutlined, PlayCircleOutlined, MenuOutlined, CloudUploadOutlined, EnvironmentOutlined} from "@ant-design/icons";
import {useDispatch, useSelector} from "react-redux";
import {setActiveMode} from "../../store/flightSlice";
import "./NavBar.css";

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
        { key: 'search', icon: <SearchOutlined className="nav-icon" />, title: '机场搜索' },
        { key: 'routeManagement', icon: <EnvironmentOutlined className="nav-icon" />, title: '航线管理' },
        { key: 'flights', icon: <CloudUploadOutlined className="nav-icon" />, title: '航班导入' },
        { key: 'control', icon: <PlayCircleOutlined className="nav-icon" />, title: '飞行控制' }
    ];

    return (
        <div className="nav-bar-container">
            {/* 展开/收起按钮 */}
            <Button
                icon={<MenuOutlined className="nav-icon" />}
                onClick={onToggleExpand}
                className="expand-button"
                shape="circle"
            />

            {/* 功能按钮 */}
            {menuItems.map(item => (
                <div key={item.key} style={{ width: '100%', paddingLeft: expanded ? '10px' : '0' }}>
                    {expanded ? (
                        <Button
                            className={`nav-button ${activeMode === item.key ? 'nav-button-active' : ''}`}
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
                            <span className="nav-button-text">{item.title}</span>
                        </Button>
                    ) : (
                        <Tooltip 
                            title={item.title} 
                            placement="right"
                            className="nav-tooltip"
                        >
                            <Button
                                className={`nav-circle-button ${activeMode === item.key ? 'nav-button-active' : ''}`}
                                icon={item.icon}
                                onClick={() => handleModeChange(item.key)}
                                style={{
                                    width: '40px',
                                    height: '40px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}
                                shape="circle"
                            />
                        </Tooltip>
                    )}
                </div>
            ))}
        </div>
    );
}