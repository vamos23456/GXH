import {createSlice} from "@reduxjs/toolkit";

const flightInitialState = {
    routes:{},
    flightStart:false,
    showRoute:true,
    displayRouteList:[],
    flightSpeed:1,
    reset:0,
    activeMode: 'search',
    currentLocation: {
        name: 'beijing',
        lon: 116.407526,
        lat: 39.904030,
        height: 3000
    },
    routeFile: '',
    availableRoutes: [],
    // 新增: 已导入的航班计划列表
    flights: [],
    noiseVisible: true,
    wallVisible: true,
}

const flightSlice = createSlice({
    name:'flight',
    initialState:flightInitialState,
    reducers:{
        showRoute(state){
          state.showRoute = !state.showRoute;
        },
        setShowRoute(state, action){
          state.showRoute = action.payload;
        },
        loadRouteData(state,action){
            state.routes[action.payload.name] = action.payload.route ;
        },
        startFlight(state){
            state.flightStart=!state.flightStart;
        },
        resetPlane(state){
            state.reset ++;
        },
        setFlightSpeed(state,action){
            state.flightSpeed = action.payload;
        },
        //清空
        setActiveMode(state, action){
            state.activeMode = action.payload;
        },
        setCurrentLocation(state, action){
            state.currentLocation = action.payload;
        },
        setRouteFile(state, action){
            state.routeFile = action.payload;
        },
        setAvailableRoutes(state, action){
            state.availableRoutes = action.payload;
        },
        clearData: ()=>flightInitialState,
        //设置那些航线需要展示
        setDisplayRouteList(state,action){
            state.displayRouteList = action.payload;
        },
        // 添加一个或多个航班计划到列表
        addFlights(state, action){
            // payload 可以是单个对象或数组
            const incoming = Array.isArray(action.payload) ? action.payload : [action.payload];
            // 去重: 按航班名唯一
            const existNames = new Set(state.flights.map(f=>f.name));
            incoming.forEach(f=>{
                if(!existNames.has(f.name)) state.flights.push(f);
            })
        },
        clearFlights(state){
            state.flights = [];
        },
        toggleNoise(state){
            state.noiseVisible = !state.noiseVisible;
        },
        toggleWall(state){
            state.wallVisible = !state.wallVisible;
        }

    }

})


export const {
    loadRouteData,
    startFlight,
    setFlightSpeed,
    resetPlane,
    showRoute,
    setShowRoute,
    setActiveMode,
    setCurrentLocation,
    setRouteFile,
    setAvailableRoutes,
    setDisplayRouteList,
    addFlights,
    clearFlights,
    toggleNoise,
    toggleWall
} = flightSlice.actions;
export default flightSlice.reducer;
