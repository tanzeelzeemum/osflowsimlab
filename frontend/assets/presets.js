function freezePresetData(data) {
    for (const child of Object.values(data)) {
        if (child !== null && typeof child === 'object') freezePresetData(child);
    }
    return Object.freeze(data);
}

// Row fields follow the editable CPU and memory tables in app.js.
export const workloadPresets = freezePresetData({
    low: {
        name: 'Low',
        scheduling: {
            processes: [
                ['P1', 0, 4, 2],
                ['P2', 1, 2, 1]
            ],
            quantum: 2
        },
        memory: {
            blocks: [['B1', 100], ['B2', 60]],
            requests: [['P1', 55], ['P2', 90]]
        },
        paging: {
            frame_count: 2,
            references: [1, 2, 1, 3, 1]
        }
    },
    moderate: {
        name: 'Moderate',
        scheduling: {
            processes: [
                ['P1', 0, 7, 2],
                ['P2', 2, 4, 1],
                ['P3', 4, 1, 3]
            ],
            quantum: 2
        },
        memory: {
            blocks: [['B1', 90], ['B2', 50], ['B3', 100], ['B4', 40]],
            requests: [['P1', 45], ['P2', 70], ['P3', 35], ['P4', 55]]
        },
        paging: {
            frame_count: 3,
            references: [7, 0, 1, 2, 0, 3, 0, 4]
        }
    },
    high: {
        name: 'High',
        scheduling: {
            processes: [
                ['P1', 0, 7, 3],
                ['P2', 0, 4, 1],
                ['P3', 0, 9, 4],
                ['P4', 0, 5, 2],
                ['P5', 0, 2, 1],
                ['P6', 0, 6, 3]
            ],
            quantum: 2
        },
        memory: {
            blocks: [['B1', 120], ['B2', 80], ['B3', 60], ['B4', 150], ['B5', 100]],
            requests: [['P1', 75], ['P2', 110], ['P3', 55], ['P4', 130], ['P5', 95], ['P6', 70]]
        },
        paging: {
            frame_count: 3,
            references: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5]
        }
    },
    mixed: {
        name: 'Mixed',
        scheduling: {
            processes: [
                ['P1', 1, 5, 3],
                ['P2', 2, 1, 1],
                ['P3', 6, 7, 2],
                ['P4', 8, 2, 1]
            ],
            quantum: 3
        },
        memory: {
            blocks: [['B1', 100], ['B2', 60], ['B3', 200], ['B4', 75], ['B5', 120]],
            requests: [['P1', 65], ['P2', 50], ['P3', 115], ['P4', 190], ['P5', 70]]
        },
        paging: {
            frame_count: 3,
            references: [1, 2, 1, 3, 4, 2, 5, 1, 2, 3]
        }
    }
});
