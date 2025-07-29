import {
    message
} from "antd";
import Search from "../NavBar/Search";
import Route from "../NavBar/Route";
import Info from "../NavBar/Info";
import Control from "../NavBar/Control";
import FlightController from "../NavBar/FlightController";
import Performance from "../NavBar/Performance";



export default function SideBar({ mode = 'search' }) {
    const [messageApi, contextHolder] = message.useMessage();

    const renderContent = () => {
        switch (mode) {
            case 'search':
                return <Search />;
            case 'route':
                return <Route />;
            case 'info':
                return <Info />;
            case 'control':
                return <Control />;
            case 'flights':
                return <FlightController />;
            case 'performance':
                return <Performance />;
            default:
                return <Search />;
        }
    };

    return (
        <>
            {/*{contextHolder}*/}
            {renderContent()}
        </>
    );
}
