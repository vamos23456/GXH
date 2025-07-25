import {createSlice} from "@reduxjs/toolkit";

const flightInitialState = {
    routePoints:[],
    flightStart:false,
    showRoute:true,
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
    availableRoutes: []
}

const flightSlice = createSlice({
    name:'flight',
    initialState:flightInitialState,
    reducers:{
        showRoute(state){
          state.showRoute = !state.showRoute;
        },
        loadData(state,action){
            state.routePoints = action.payload;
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
    }
    },

)


export const {loadData,
    startFlight,
    setFlightSpeed,
    resetPlane,
    showRoute,
    setActiveMode,
    setCurrentLocation,
    setRouteFile,
    setAvailableRoutes
} = flightSlice.actions;
export default flightSlice.reducer;
