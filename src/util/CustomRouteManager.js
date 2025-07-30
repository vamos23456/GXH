/**
 * 自定义航线管理器
 * 负责管理自定义航线的保存、加载、更新等操作
 */

import { calculateRouteStats } from './RouteUtils';

export const CUSTOM_AIRPORT_CODE = 'CUSTOM';
const CUSTOM_ROUTES_BASE_PATH = '/data/airports/CUSTOM';
const MANIFEST_PATH = `${CUSTOM_ROUTES_BASE_PATH}/manifest.json`;
const ROUTES_PATH = `${CUSTOM_ROUTES_BASE_PATH}/route`;

/**
 * 生成自定义航线文件名
 * @param {string} routeName - 航线名称
 * @param {string} timestamp - 时间戳（可选）
 * @returns {string} 文件名
 */
export function generateCustomRouteFileName(routeName, timestamp) {
    const cleanName = routeName.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
    const timeStr = timestamp || new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    return `CUSTOM_${cleanName}_${timeStr}.csv`;
}

/**
 * 将航路点数据转换为CSV格式
 * @param {Array} waypoints - 航路点数组
 * @returns {string} CSV内容
 */
export function convertWaypointsToCSV(waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length === 0) {
        throw new Error('航路点数据无效');
    }

    const headers = ['Num', 'Id', 'Lat', 'Lon', 'Alt'];
    const csvRows = [headers.join(',')];

    waypoints.forEach((waypoint, index) => {
        const row = [
            index,
            waypoint.name || waypoint.Id || `航路点${index + 1}`,
            waypoint.Lat || waypoint.lat,
            waypoint.Lon || waypoint.lon,
            waypoint.Alt || waypoint.alt || 0
        ];
        csvRows.push(row.join(','));
    });

    return csvRows.join('\n');
}

/**
 * 生成并下载CSV文件
 * @param {Array} waypoints - 航路点数组
 * @param {string} fileName - 文件名（不包含扩展名）
 */
export function downloadCSVFile(waypoints, fileName) {
    try {
        const csvContent = convertWaypointsToCSV(waypoints);
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        
        if (link.download !== undefined) {
            const url = URL.createObjectURL(blob);
            link.setAttribute('href', url);
            link.setAttribute('download', `${fileName}.csv`);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }
    } catch (error) {
        console.error('下载CSV文件失败:', error);
        throw error;
    }
}

/**
 * 从CSV内容解析航路点数据
 * @param {string} csvContent - CSV内容
 * @returns {Array} 航路点数组
 */
export function parseCSVToWaypoints(csvContent) {
    const lines = csvContent.trim().split('\n');
    if (lines.length < 2) {
        throw new Error('CSV文件格式无效');
    }

    const headers = lines[0].split(',').map(h => h.trim());
    const waypoints = [];

    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim());
        if (values.length < headers.length) continue;

        const waypoint = {};
        headers.forEach((header, index) => {
            switch (header.toLowerCase()) {
                case 'num':
                    waypoint.Num = parseInt(values[index]) || 0;
                    break;
                case 'id':
                    waypoint.Id = values[index];
                    waypoint.name = values[index];
                    break;
                case 'lat':
                    waypoint.Lat = parseFloat(values[index]);
                    break;
                case 'lon':
                    waypoint.Lon = parseFloat(values[index]);
                    break;
                case 'alt':
                    waypoint.Alt = parseFloat(values[index]) || 0;
                    break;
            }
        });

        if (!isNaN(waypoint.Lat) && !isNaN(waypoint.Lon)) {
            waypoints.push(waypoint);
        }
    }

    return waypoints;
}

/**
 * 加载自定义航线清单
 * @returns {Promise<Array>} 航线清单
 */
export async function loadCustomRouteManifest() {
    try {
        console.log('正在加载自定义航线清单，路径:', MANIFEST_PATH);

        // 首先尝试从localStorage获取
        const localData = localStorage.getItem('customRouteManifest');
        if (localData) {
            try {
                const parsedData = JSON.parse(localData);
                console.log('从localStorage加载自定义航线清单:', parsedData);
                if (Array.isArray(parsedData) && parsedData.length > 0) {
                    return parsedData;
                }
            } catch (e) {
                console.warn('localStorage数据解析失败:', e);
            }
        }

        // 如果localStorage没有数据，尝试从文件加载
        const response = await fetch(MANIFEST_PATH);
        console.log('响应状态:', response.status, response.statusText);

        if (!response.ok) {
            // 如果manifest文件不存在，返回空数组
            if (response.status === 404) {
                console.warn('自定义航线清单文件不存在，返回空数组');
                return [];
            }
            throw new Error(`加载清单失败: ${response.status}`);
        }

        const manifest = await response.json();
        console.log('成功加载自定义航线清单:', manifest);

        // 保存到localStorage作为缓存
        localStorage.setItem('customRouteManifest', JSON.stringify(manifest));

        return Array.isArray(manifest) ? manifest : [];
    } catch (error) {
        console.error('加载自定义航线清单失败:', error);
        return [];
    }
}

/**
 * 保存自定义航线清单
 * @param {Array} manifest - 航线清单
 * @returns {Promise<boolean>} 是否保存成功
 */
export async function saveCustomRouteManifest(manifest) {
    try {
        // 注意：在实际的Web环境中，无法直接写入文件到public目录
        // 这里提供一个模拟的保存机制，实际应用中需要后端API支持
        console.log('保存自定义航线清单:', manifest);
        
        // 将清单保存到localStorage作为备份
        localStorage.setItem('customRouteManifest', JSON.stringify(manifest));
        
        return true;
    } catch (error) {
        console.error('保存自定义航线清单失败:', error);
        return false;
    }
}

/**
 * 添加新的自定义航线到清单
 * @param {Object} routeInfo - 航线信息
 * @returns {Promise<boolean>} 是否添加成功
 */
export async function addRouteToManifest(routeInfo) {
    try {
        const manifest = await loadCustomRouteManifest();
        
        const newEntry = {
            key: manifest.length,
            name: routeInfo.fileName,
            displayName: routeInfo.displayName || routeInfo.name,
            description: routeInfo.description || '',
            createdAt: new Date().toISOString(),
            waypoints: routeInfo.waypoints?.length || 0,
            distance: routeInfo.stats?.totalDistance || 0,
            estimatedTime: routeInfo.stats?.estimatedTime || 0,
            targetDirectory: routeInfo.targetDirectory || 'CUSTOM'
        };

        manifest.push(newEntry);
        
        const success = await saveCustomRouteManifest(manifest);
        return success;
    } catch (error) {
        console.error('添加航线到清单失败:', error);
        return false;
    }
}

/**
 * 从清单中移除航线
 * @param {string} fileName - 文件名
 * @returns {Promise<boolean>} 是否移除成功
 */
export async function removeRouteFromManifest(fileName) {
    try {
        const manifest = await loadCustomRouteManifest();
        const filteredManifest = manifest.filter(item => item.name !== fileName);
        
        // 重新分配key
        filteredManifest.forEach((item, index) => {
            item.key = index;
        });
        
        const success = await saveCustomRouteManifest(filteredManifest);
        return success;
    } catch (error) {
        console.error('从清单移除航线失败:', error);
        return false;
    }
}

/**
 * 保存自定义航线到文件系统（模拟）
 * @param {Object} route - 航线对象
 * @param {string} targetDirectory - 目标目录，默认为CUSTOM
 * @returns {Promise<Object>} 保存结果
 */
export async function saveCustomRouteToFile(route, targetDirectory = 'CUSTOM') {
    try {
        const fileName = generateCustomRouteFileName(route.name);
        const csvContent = convertWaypointsToCSV(route.waypoints);
        const stats = calculateRouteStats(route.waypoints);
        
        // 在实际应用中，这里需要调用后端API来保存文件
        // 现在我们模拟保存过程并将数据存储在localStorage中
        const routeData = {
            fileName,
            csvContent,
            route: {
                ...route,
                stats
            },
            targetDirectory
        };
        
        // 保存到localStorage，使用目录作为key的一部分
        const storageKey = `savedCustomRoutes_${targetDirectory}`;
        const savedRoutes = JSON.parse(localStorage.getItem(storageKey) || '{}');
        savedRoutes[fileName] = routeData;
        localStorage.setItem(storageKey, JSON.stringify(savedRoutes));
        
        // 添加到清单
        const manifestSuccess = await addRouteToManifest({
            fileName,
            displayName: route.name,
            description: route.description,
            waypoints: route.waypoints,
            stats,
            targetDirectory
        });
        
        if (!manifestSuccess) {
            console.warn('添加到清单失败，但文件已保存');
        }
        
        return {
            success: true,
            fileName,
            filePath: `/data/airports/${targetDirectory}/route/${fileName}`,
            stats,
            targetDirectory
        };
    } catch (error) {
        console.error('保存自定义航线失败:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * 加载自定义航线文件
 * @param {string} fileName - 文件名
 * @returns {Promise<Array>} 航路点数组
 */
export async function loadCustomRouteFile(fileName) {
    try {
        // 首先尝试从localStorage加载
        const savedRoutes = JSON.parse(localStorage.getItem('savedCustomRoutes') || '{}');
        if (savedRoutes[fileName]) {
            const csvContent = savedRoutes[fileName].csvContent;
            return parseCSVToWaypoints(csvContent);
        }
        
        // 如果localStorage中没有，尝试从文件系统加载
        const filePath = `${ROUTES_PATH}/${fileName}`;
        const response = await fetch(filePath);
        
        if (!response.ok) {
            throw new Error(`加载文件失败: ${response.status}`);
        }
        
        const csvContent = await response.text();
        return parseCSVToWaypoints(csvContent);
    } catch (error) {
        console.error('加载自定义航线文件失败:', error);
        throw error;
    }
}

/**
 * 删除自定义航线
 * @param {string} fileName - 文件名
 * @returns {Promise<boolean>} 是否删除成功
 */
export async function deleteCustomRoute(fileName) {
    try {
        // 从localStorage删除
        const savedRoutes = JSON.parse(localStorage.getItem('savedCustomRoutes') || '{}');
        delete savedRoutes[fileName];
        localStorage.setItem('savedCustomRoutes', JSON.stringify(savedRoutes));
        
        // 从清单中移除
        const manifestSuccess = await removeRouteFromManifest(fileName);
        
        return manifestSuccess;
    } catch (error) {
        console.error('删除自定义航线失败:', error);
        return false;
    }
}

/**
 * 获取所有自定义航线的统计信息
 * @returns {Promise<Object>} 统计信息
 */
export async function getCustomRoutesStats() {
    try {
        const manifest = await loadCustomRouteManifest();
        const savedRoutes = JSON.parse(localStorage.getItem('savedCustomRoutes') || '{}');
        
        return {
            totalRoutes: manifest.length,
            totalWaypoints: manifest.reduce((sum, route) => sum + (route.waypoints || 0), 0),
            totalDistance: manifest.reduce((sum, route) => sum + (route.distance || 0), 0),
            totalTime: manifest.reduce((sum, route) => sum + (route.estimatedTime || 0), 0),
            localStorageRoutes: Object.keys(savedRoutes).length
        };
    } catch (error) {
        console.error('获取统计信息失败:', error);
        return {
            totalRoutes: 0,
            totalWaypoints: 0,
            totalDistance: 0,
            totalTime: 0,
            localStorageRoutes: 0
        };
    }
}

export default {
    generateCustomRouteFileName,
    convertWaypointsToCSV,
    parseCSVToWaypoints,
    downloadCSVFile,
    loadCustomRouteManifest,
    saveCustomRouteManifest,
    addRouteToManifest,
    removeRouteFromManifest,
    saveCustomRouteToFile,
    loadCustomRouteFile,
    deleteCustomRoute,
    getCustomRoutesStats,
    CUSTOM_AIRPORT_CODE
};
