import './App.css';
import SideBar from "./Components/SideBar/SideBar";
import CesiumMap from "./Components/CesiumMap/CesiumMap.jsx"

import {Layout,Splitter} from "antd";
import HeaderBar from "./Components/HeaderBar/HeaderBar";
import { useState } from 'react';

import NavBar from "@/Components/NavBar/NavBar";

const {Header} = Layout

function App() {
  const [sidebarMode, setSidebarMode] = useState('search');
  const [navExpanded, setNavExpanded] = useState(false);
  
  return (
    <div className="App">
        <Layout className="Container">
            {/* 可展开的左侧功能导航栏 */}
            <div style={{ 
                position: 'fixed',
                left: 0,
                top: 0,
                width: navExpanded ? '200px' : '60px',
                height: '100vh', 
                background: '#f5f5f5',
                display: 'flex',
                flexDirection: 'column',
                alignItems: navExpanded ? 'flex-start' : 'center',
                paddingTop: '20px',
                gap: '12px',
                zIndex: 1000,
                borderRight: '1px solid #d9d9d9',
                transition: 'width 0.3s ease',
                overflow: 'hidden'
            }}>
                <NavBar
                    onModeChange={setSidebarMode} 
                    expanded={navExpanded}
                    onToggleExpand={() => setNavExpanded(!navExpanded)}
                />
            </div>
            
            {/* 主要内容区域，左边留出导航栏空间 */}
            <div style={{ 
                marginLeft: navExpanded ? '200px' : '60px', 
                height: '100vh',
                transition: 'margin-left 0.3s ease'
            }}>
                <Splitter layout="vertical">
                    <Splitter.Panel defaultSize="17%" min="10%" max="20%">
                        <Header className="Header" style={{ padding: 0}}>
                            <HeaderBar />
                        </Header>
                    </Splitter.Panel>
                    <Splitter.Panel>
                        <Splitter
                            className="Dash"
                            layout="horizontal"
                        >
                            <Splitter.Panel
                                defaultSize="30%"
                                min="5%"
                                max="70%"
                                collapsible
                            >
                                <SideBar mode={sidebarMode} onModeChange={setSidebarMode} />
                            </Splitter.Panel>
                            <Splitter.Panel>
                                <CesiumMap/>
                            </Splitter.Panel>
                        </Splitter>
                    </Splitter.Panel>
                </Splitter>
            </div>
        </Layout>
    </div>
  );
}

export default App;