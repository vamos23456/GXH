import {
    message
} from "antd";
import {useSelector} from "react-redux";
import Search from "../NavBar/Search";
import Route from "../NavBar/Route";
import Info from "../NavBar/Info";
import Control from "../NavBar/Control";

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
            default:
                return <Search />;
        }
    };

    return (
        <>
            {contextHolder}
            {renderContent()}
        </>
    );
}
