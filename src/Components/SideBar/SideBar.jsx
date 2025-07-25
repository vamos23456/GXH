import {
    message
} from "antd";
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
            case 'flights':
                return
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
