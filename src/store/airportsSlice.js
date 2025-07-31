import {createAsyncThunk, createSlice} from "@reduxjs/toolkit";
import Papa from 'papaparse'
import {useMemo} from "react";
import {useSelector} from "react-redux";

export const fetchAirports = createAsyncThunk(
    'airports/fetch',
    async()=>{
        // In a CRA-based build you need to reference static assets that live in
        // the `public` folder through either an absolute path ("/file") or via
        // `process.env.PUBLIC_URL`.  Using `process.env.PUBLIC` (without the
        // `_URL` suffix) will resolve to `undefined`, causing the request to be
        // made to "undefined/...", which the dev-server silently redirects to
        // `index.html`.  That is why Redux DevTools shows an HTML document
        // instead of the expected CSV content.

        const url = `${process.env.PUBLIC_URL || ""}/data/AirportLocation.csv`;

        const resp = await fetch(url);
        if(!resp.ok) throw new Error(`HTTP ${resp.status}`)

        const text = await resp.text();
        return new Promise((resolve, reject) =>{
            Papa.parse(text, {
                header:true,
                dynamicTyping:true,
                complete: result => {
                    // Papa returns an extra empty row at the end for some CSVs;
                    // filter those out so that we only keep records that have a
                    // "Name" column.
                    const rows = result.data.filter(r => r.Name);
                    resolve(rows);
                },
                error:reject,
            })
        })
    }
)

const airportsSlice = createSlice(
    {
        name:'airports',
        initialState:{
            data:[],
            status:' idle',
            error:null,
        },
        reducers:{},
        extraReducers: (builder)=>{
            builder
                .addCase(fetchAirports.pending, (state)=>{
                state.status = 'loading';
            })
                .addCase(fetchAirports.fulfilled, (state,action)=>{
                    state.status='succeeded';
                    state.data = action.payload
                })
                .addCase(fetchAirports.rejected,(state,action)=>{
                    state.status='failed';
                    state.error=action.error.message
                })
        }
    }
)

export default airportsSlice.reducer;
export const selectAirports = (state) => state.airports.data;
export const selectAirportsStatus = (state) => state.airports.status;
export const selectAirportsError = (state) => state.airports.error;


export const useAirportOptions = () => {
    const airports = useSelector(selectAirports);
    return useMemo(
        () => {
            const airportOptions = airports.map(a => ({
                label: a.Name,
                value: a.Name,
                position: {
                    lon: a.Lon,
                    lat: a.Lat,
                },
            }));

            // 添加自定义航线选项
            airportOptions.unshift({
                label: '自定义航线 (CUSTOM)',
                value: 'CUSTOM',
                position: {
                    lon: 116.407526, // 默认位置（北京）
                    lat: 39.904030,
                },
                isCustom: true
            });

            return airportOptions;
        },
        [airports],
    );
};
