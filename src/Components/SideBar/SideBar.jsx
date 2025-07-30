import {
    message
} from "antd";
import Search from "../NavBar/Search";
import RouteChoice from "../NavBar/RouteChoice";
import CustomRoute from "../NavBar/CustomRoute";
import Info from "../NavBar/Info";
import Control from "../NavBar/Control";
import FlightController from "../NavBar/FlightController";
import RouteManagement from "../NavBar/RouteManagement";



export default function SideBar({ mode = 'search' }) {
    const [messageApi, contextHolder] = message.useMessage();

    const renderContent = () => {
        switch (mode) {
            case 'search':
                return <Search />;
            case 'routeManagement':
                return <RouteManagement />;
            case 'control':
                return <Control />;
            case 'flights':
                return <FlightController />;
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
