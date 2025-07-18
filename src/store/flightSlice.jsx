import {createSlice} from "@reduxjs/toolkit";

const flightInitialState = {
    routePoints:[],
    flightStart:false,
    flightSpeed:30,
    reset:0,
}

const flightSlice = createSlice({
    name:'flight',
    initialState:flightInitialState,
    reducers:{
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
        clearData: ()=>flightInitialState,
    }
    },

)


export const {loadData,startFlight,setFlightSpeed,resetPlane} = flightSlice.actions;
export default flightSlice.reducer;
