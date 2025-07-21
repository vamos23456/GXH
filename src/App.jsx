import './App.css';
import SideBar from "./Components/SideBar/SideBar";
import CesiumMap from "./Components/CesiumMap/CesiumMap.jsx"
import {Layout,Splitter} from "antd";
import HeaderBar from "./Components/HeaderBar/HeaderBar";
import { useState } from 'react';

const {Header} = Layout

function App() {
  const [sidebarMode, setSidebarMode] = useState('search'); // 默认显示机场搜索
  
  return (
    <div className="App">
        <Layout className="Container">
            <Splitter layout="vertical">
                <Splitter.Panel defaultSize="17%" min="10%" max="20%">
                    <Header className="Header">
                        <HeaderBar onSidebarModeChange={setSidebarMode} />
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
                            <SideBar mode={sidebarMode} />
                        </Splitter.Panel>
                        <Splitter.Panel>
                            <CesiumMap/>
                        </Splitter.Panel>
                    </Splitter>
                </Splitter.Panel>
            </Splitter>
        </Layout>
    </div>
  );
}

export default App;