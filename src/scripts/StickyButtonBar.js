// File: src/scripts/StickyButtonBar.js
// Improved integration with NetworkTopology3D
export class StickyButtonBar {
    constructor(topology3D) {
        if (!topology3D) {
            console.warn('StickyButtonBar: No topology3D instance provided');
            return;
        }
        
        this.topology = topology3D;
        this.setupGlobalFunctions();
        
        console.log('StickyButtonBar initialized with global function handlers');
    }
    
    setupGlobalFunctions() {
        // View control
        window.setTopologyView = (view) => {
            if (this.topology && typeof this.topology.setView === 'function') {
                this.topology.setView(view);
            }
        };
        
        // Rotation control
        window.toggleTopologyRotation = () => {
            if (this.topology && typeof this.topology.toggleRotation === 'function') {
                this.topology.toggleRotation();
            }
        };
        
        // Traffic animation control
        window.toggleTopologyTraffic = () => {
            if (this.topology && typeof this.topology.toggleTraffic === 'function') {
                this.topology.toggleTraffic();
            }
        };
        
        // Labels control
        window.toggleTopologyLabels = () => {
            if (this.topology && typeof this.topology.toggleLabels === 'function') {
                this.topology.toggleLabels();
            }
        };
        
        // Zoom control
        window.setTopologyZoom = (value) => {
            if (this.topology && typeof this.topology.setZoom === 'function') {
                this.topology.setZoom(value);
            }
        };
        
        // Node info control
        window.hideTopologyNodeInfo = () => {
            if (this.topology && typeof this.topology.hideNodeInfo === 'function') {
                this.topology.hideNodeInfo();
            } else {
                // Fallback
                const nodeInfo = document.getElementById('nodeInfo');
                if (nodeInfo) nodeInfo.classList.remove('active');
            }
        };
    }
    
    destroy() {
        // Cleanup global functions
        delete window.setTopologyView;
        delete window.toggleTopologyRotation;
        delete window.toggleTopologyTraffic;
        delete window.toggleTopologyLabels;
        delete window.setTopologyZoom;
        delete window.hideTopologyNodeInfo;
        
        console.log('StickyButtonBar destroyed');
    }
}