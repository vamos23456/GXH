import './App.css';
import SideBar from "./Components/SideBar/SideBar";
import CesiumMap from "./Components/CesiumMap/CesiumMap.jsx"
import ErrorBoundary from "./Components/ErrorBoundary";

import {Layout,Splitter} from "antd";
import HeaderBar from "./Components/HeaderBar/HeaderBar";
import { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';

import NavBar from "@/Components/NavBar/NavBar";
import { initializeCustomRoutesData } from '@/util/InitializeCustomRoutes';

const {Header} = Layout

function App() {
  const sidebarMode = useSelector(state => state.flight.activeMode);
  const [navExpanded, setNavExpanded] = useState(false);

  // 初始化自定义航线数据
  useEffect(() => {
    initializeCustomRoutesData();
  }, []);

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
                overflow: 'hidden'
            }}>
                <NavBar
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
                    {/*<Splitter.Panel defaultSize="17%" min="10%" max="20%">*/}
                    {/*    <Header className="Header" style={{ padding: 0}}>*/}
                    {/*        <HeaderBar />*/}
                    {/*    </Header>*/}
                    {/*</Splitter.Panel>*/}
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
                                <SideBar mode={sidebarMode} />
                            </Splitter.Panel>
                            <Splitter.Panel>
                                <ErrorBoundary>
                                    <CesiumMap/>
                                </ErrorBoundary>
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
