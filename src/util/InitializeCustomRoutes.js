/**
 * 初始化自定义航线数据
 * 用于在开发环境中预设一些测试数据
 */

/**
 * 初始化localStorage中的自定义航线数据
 */
export function initializeCustomRoutesData() {
    // 检查是否已经有数据
    const existingData = localStorage.getItem('customRouteManifest');
    if (existingData) {
        try {
            const parsed = JSON.parse(existingData);
            if (Array.isArray(parsed) && parsed.length > 0) {
                console.log('自定义航线数据已存在，跳过初始化');
                return;
            }
        } catch (e) {
            console.warn('解析现有数据失败，重新初始化');
        }
    }

    // 创建示例数据
    const sampleManifest = [
        {
            key: 0,
            name: "CUSTOM_SAMPLE_ROUTE_001.csv",
            displayName: "珠海到广州航线",
            description: "从珠海金湾机场到广州白云机场的示例航线",
            createdAt: "2024-01-01T00:00:00.000Z",
            waypoints: 5,
            distance: 156.78,
            estimatedTime: 0.63
        },
        {
            key: 1,
            name: "CUSTOM_COASTAL_ROUTE_002.csv",
            displayName: "沿海观光航线",
            description: "沿着海岸线的观光飞行路线",
            createdAt: "2024-01-02T00:00:00.000Z",
            waypoints: 8,
            distance: 245.32,
            estimatedTime: 0.98
        }
    ];

    // 保存到localStorage
    localStorage.setItem('customRouteManifest', JSON.stringify(sampleManifest));
    console.log('已初始化自定义航线示例数据:', sampleManifest);

    // 同时保存示例航线文件数据
    const sampleRoutes = {
        'CUSTOM_SAMPLE_ROUTE_001.csv': {
            fileName: 'CUSTOM_SAMPLE_ROUTE_001.csv',
            csvContent: `Num,Id,Lat,Lon,Alt
0,起飞点,21.976932,110.915682,0
1,航路点1,21.980000,110.920000,5000
2,航路点2,21.985000,110.930000,8000
3,航路点3,21.990000,110.940000,10000
4,降落点,21.995000,110.950000,0`,
            route: {
                name: "珠海到广州航线",
                description: "从珠海金湾机场到广州白云机场的示例航线",
                waypoints: [
                    { id: 1, name: "起飞点", Lon: 110.915682, Lat: 21.976932, Alt: 0 },
                    { id: 2, name: "航路点1", Lon: 110.920000, Lat: 21.980000, Alt: 5000 },
                    { id: 3, name: "航路点2", Lon: 110.930000, Lat: 21.985000, Alt: 8000 },
                    { id: 4, name: "航路点3", Lon: 110.940000, Lat: 21.990000, Alt: 10000 },
                    { id: 5, name: "降落点", Lon: 110.950000, Lat: 21.995000, Alt: 0 }
                ]
            }
        },
        'CUSTOM_COASTAL_ROUTE_002.csv': {
            fileName: 'CUSTOM_COASTAL_ROUTE_002.csv',
            csvContent: `Num,Id,Lat,Lon,Alt
0,珠海金湾机场,22.006389,113.376111,0
1,香洲湾,22.270000,113.570000,3000
2,澳门半岛,22.200000,113.550000,5000
3,横琴岛,22.133333,113.350000,8000
4,万山群岛,21.950000,113.750000,10000
5,深圳湾,22.500000,113.930000,8000
6,香港维港,22.290000,114.170000,5000
7,广州白云机场,23.392436,113.298786,0`,
            route: {
                name: "沿海观光航线",
                description: "沿着海岸线的观光飞行路线",
                waypoints: [
                    { id: 1, name: "珠海金湾机场", Lon: 113.376111, Lat: 22.006389, Alt: 0 },
                    { id: 2, name: "香洲湾", Lon: 113.570000, Lat: 22.270000, Alt: 3000 },
                    { id: 3, name: "澳门半岛", Lon: 113.550000, Lat: 22.200000, Alt: 5000 },
                    { id: 4, name: "横琴岛", Lon: 113.350000, Lat: 22.133333, Alt: 8000 },
                    { id: 5, name: "万山群岛", Lon: 113.750000, Lat: 21.950000, Alt: 10000 },
                    { id: 6, name: "深圳湾", Lon: 113.930000, Lat: 22.500000, Alt: 8000 },
                    { id: 7, name: "香港维港", Lon: 114.170000, Lat: 22.290000, Alt: 5000 },
                    { id: 8, name: "广州白云机场", Lon: 113.298786, Lat: 23.392436, Alt: 0 }
                ]
            }
        }
    };

    localStorage.setItem('savedCustomRoutes', JSON.stringify(sampleRoutes));
    console.log('已初始化自定义航线文件数据');
}

/**
 * 清除所有自定义航线数据
 */
export function clearCustomRoutesData() {
    localStorage.removeItem('customRouteManifest');
    localStorage.removeItem('savedCustomRoutes');
    localStorage.removeItem('customRoutes');
    console.log('已清除所有自定义航线数据');
}

/**
 * 获取自定义航线统计信息
 */
export function getCustomRoutesInfo() {
    const manifest = localStorage.getItem('customRouteManifest');
    const routes = localStorage.getItem('savedCustomRoutes');
    const customRoutes = localStorage.getItem('customRoutes');

    return {
        hasManifest: !!manifest,
        manifestCount: manifest ? JSON.parse(manifest).length : 0,
        hasRoutes: !!routes,
        routesCount: routes ? Object.keys(JSON.parse(routes)).length : 0,
        hasCustomRoutes: !!customRoutes,
        customRoutesCount: customRoutes ? JSON.parse(customRoutes).length : 0
    };
}

export default {
    initializeCustomRoutesData,
    clearCustomRoutesData,
    getCustomRoutesInfo
};
