// The graph keeps its view choices through whatever the host passes in here.
// Until the host does, and for per-window values, they live in memory.
function memoryStorage() {
	const values = new Map();
	return {
		getItem: (key) => (values.has(key) ? values.get(key) : null),
		setItem: (key, value) => { values.set(key, String(value)); },
		removeItem: (key) => { values.delete(key); },
	};
}

let host = memoryStorage();
export function setGraphStorage(storage) { host = storage; }

const deviceStore = {
	getItem: (key) => host.getItem(key),
	setItem: (key, value) => host.setItem(key, String(value)),
	removeItem: (key) => host.removeItem(key),
};
const windowStore = memoryStorage();
export { deviceStore as localStorage, windowStore as sessionStorage };
