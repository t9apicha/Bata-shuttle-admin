"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Search,
  Route as RouteIcon,
  Plus,
  Pencil,
  X,
  Save,
  Loader2,
  Undo2,
  Trash2,
  MapPin,
  AlertTriangle,
} from "lucide-react";
import "leaflet/dist/leaflet.css";

// ชุดสีแนะนำสำหรับเลือกใช้งานด่วน
const PRESET_COLORS = [
  { name: "Red", hex: "#EF4444" },
  { name: "Blue", hex: "#3B82F6" },
  { name: "Emerald", hex: "#10B981" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Purple", hex: "#8B5CF6" },
  { name: "Pink", hex: "#EC4899" },
  { name: "Cyan", hex: "#06B6D4" },
  { name: "Indigo", hex: "#4F46E5" },
];

// แปลงข้อมูล GeoJSON จากฐานข้อมูลให้เป็นพิกัด [lat, lng] สำหรับวาดบน Leaflet
function extractLatLngsFromGeoJSON(raw: any): [number, number][] {
  if (!raw) return [];
  let data = raw;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return [];
    }
  }

  let coords: any[] = [];
  if (data.type === "FeatureCollection" && Array.isArray(data.features)) {
    const lineFeature = data.features.find(
      (f: any) => f.geometry?.type === "LineString"
    );
    if (lineFeature) coords = lineFeature.geometry.coordinates;
  } else if (data.type === "Feature" && data.geometry?.type === "LineString") {
    coords = data.geometry.coordinates;
  } else if (data.type === "LineString" && Array.isArray(data.coordinates)) {
    coords = data.coordinates;
  }

  return coords
    .filter((c) => Array.isArray(c) && c.length >= 2)
    .map(([lng, lat]) => [Number(lat), Number(lng)]);
}

// แปลงพิกัด [lat, lng] ที่คลิกบนแผนที่กลับเป็น GeoJSON สำหรับบันทึกลง Supabase
function buildGeoJSONFromLatLngs(points: [number, number][]) {
  if (!points || points.length === 0) return null;
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: points.map(([lat, lng]) => [lng, lat]),
        },
      },
    ],
  };
}

export default function RoutesPage() {
  const [routes, setRoutes] = useState<any[]>([]);
  const [stops, setStops] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  // State สำหรับหน้าต่าง Pop-up (เพิ่มและแก้ไขเส้นทาง)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // State สำหรับหน้าต่าง Pop-up ยืนยันการลบเส้นทาง
  const [deletingRoute, setDeletingRoute] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // State ฟอร์มข้อมูลเส้นทาง
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#EF4444");
  const [isActive, setIsActive] = useState(true);
  const [pathPoints, setPathPoints] = useState<[number, number][]>([]);

  // Refs สำหรับแผนที่วาดเส้นทางใน Modal
  const drawerMapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const drawLayerRef = useRef<any>(null);
  const leafletLibRef = useRef<any>(null);

  useEffect(() => {
    fetchRoutes();
    fetchStops();
  }, []);

  async function fetchRoutes() {
    setIsLoading(true);
    const { data, error } = await supabase
      .from("routes")
      .select("id, code, name, description, color, path_coordinates, isActive")
      .order("id");

    if (data) {
      setRoutes(data);
    } else if (error) {
      console.error("Error fetching routes:", error);
    }
    setIsLoading(false);
  }

  async function fetchStops() {
    const { data } = await supabase
      .from("stops")
      .select("id, code, name, latitude, longitude, isActive")
      .eq("isActive", true);

    if (data) {
      setStops(data);
    }
  }

  // สร้างแผนที่สำหรับคลิกลากเส้นเมื่อเปิด Modal
  useEffect(() => {
    if (!isModalOpen) return;

    let isMounted = true;

    async function initDrawerMap() {
      if (!drawerMapRef.current) return;
      const L = (await import("leaflet")).default;
      if (!isMounted || !drawerMapRef.current) return;

      leafletLibRef.current = L;

      if (!mapInstanceRef.current) {
        const map = L.map(drawerMapRef.current).setView([13.9655, 100.5865], 16);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap",
        }).addTo(map);

        // แสดงตำแหน่งป้ายจอดเป็นจุดอ้างอิงบนแผนที่
        stops.forEach((stop) => {
          if (stop.latitude && stop.longitude) {
            const stopPin = L.divIcon({
              className: "ref-stop-pin",
              html: `<div style="background:#ffffff;border:2px solid #64748b;color:#334155;border-radius:9999px;padding:1px 5px;font-size:9px;font-weight:700;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,0.2);">${stop.code}</div>`,
              iconSize: [28, 18],
              iconAnchor: [14, 9],
            });
            L.marker([stop.latitude, stop.longitude], {
              icon: stopPin,
              interactive: false,
            }).addTo(map);
          }
        });

        const drawLayer = L.layerGroup().addTo(map);
        drawLayerRef.current = drawLayer;
        mapInstanceRef.current = map;

        // คลิกบนแผนที่เพื่อเพิ่มจุดพิกัดเส้นทาง
        map.on("click", (e: any) => {
          const lat = Number(e.latlng.lat.toFixed(6));
          const lng = Number(e.latlng.lng.toFixed(6));
          setPathPoints((prev) => [...prev, [lat, lng]]);
        });

        setTimeout(() => {
          map.invalidateSize();
        }, 250);
      }
    }

    initDrawerMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        drawLayerRef.current = null;
      }
    };
  }, [isModalOpen, stops]);

  // อัปเดตเส้นและจุดพิกัดบนแผนที่ตัวอย่างทุกครั้งที่คลิกเพิ่มจุด หรือเปลี่ยนสีเส้นทาง
  useEffect(() => {
    const L = leafletLibRef.current;
    const map = mapInstanceRef.current;
    const layerGroup = drawLayerRef.current;

    if (!L || !map || !layerGroup) return;

    layerGroup.clearLayers();

    if (pathPoints.length > 0) {
      // วาดเส้นเชื่อมจุดพิกัดตามสีที่เลือก
      const polyline = L.polyline(pathPoints, {
        color: color || "#EF4444",
        weight: 5,
        opacity: 0.9,
      }).addTo(layerGroup);

      // วาดจุดแต่ละจุดบนเส้นทาง
      pathPoints.forEach((pt, index) => {
        const isStart = index === 0;
        const isEnd = index === pathPoints.length - 1 && pathPoints.length > 1;
        L.circleMarker(pt, {
          radius: isStart || isEnd ? 6 : 4,
          fillColor: isStart ? "#10B981" : color || "#EF4444",
          color: "#ffffff",
          weight: 2,
          fillOpacity: 1,
        })
          .bindTooltip(
            isStart ? "จุดเริ่มต้น" : isEnd ? "จุดสิ้นสุด" : `จุดที่ ${index + 1}`,
            { direction: "top" }
          )
          .addTo(layerGroup);
      });

      // จัดมุมกล้องให้พอดีกับเส้นทางเดิมตอนเปิดหน้าแก้ไขครั้งแรก
      if (
        pathPoints.length > 1 &&
        editingRoute &&
        layerGroup.getLayers().length === pathPoints.length + 1
      ) {
        map.fitBounds(polyline.getBounds(), { padding: [30, 30], maxZoom: 17 });
      }
    }
  }, [pathPoints, color, isModalOpen, editingRoute]);

  // เปิดหน้าต่างเพิ่มเส้นทางใหม่
  const openAddModal = () => {
    setEditingRoute(null);
    setCode("");
    setName("");
    setDescription("");
    setColor("#EF4444");
    setIsActive(true);
    setPathPoints([]);
    setIsModalOpen(true);
  };

  // เปิดหน้าต่างแก้ไขเส้นทางเดิม
  const openEditModal = (route: any) => {
    setEditingRoute(route);
    setCode(route.code || "");
    setName(route.name || "");
    setDescription(route.description || "");
    setColor(route.color || "#EF4444");
    setIsActive(Boolean(route.isActive));
    setPathPoints(extractLatLngsFromGeoJSON(route.path_coordinates));
    setIsModalOpen(true);
  };

  // บันทึกเส้นทาง (ทั้งเพิ่มใหม่และแก้ไข)
  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;

    setIsSubmitting(true);
    const geoJsonData = buildGeoJSONFromLatLngs(pathPoints);

    const payload = {
      code: code.trim(),
      name: name.trim(),
      description: description.trim() ? description.trim() : null,
      color: color,
      path_coordinates: geoJsonData,
      isActive: isActive,
      updatedAt: new Date().toISOString(),
    };

    if (editingRoute) {
      const { error } = await supabase
        .from("routes")
        .update(payload)
        .eq("id", editingRoute.id);

      if (!error) {
        await fetchRoutes();
        setIsModalOpen(false);
        setEditingRoute(null);
      } else {
        console.error("Error updating route:", error);
        alert(`ไม่สามารถแก้ไขเส้นทางได้: ${error.message}`);
      }
    } else {
      const { error } = await supabase.from("routes").insert([payload]);

      if (!error) {
        await fetchRoutes();
        setIsModalOpen(false);
      } else {
        console.error("Error adding route:", error);
        alert(`ไม่สามารถเพิ่มเส้นทางได้: ${error.message}`);
      }
    }
    setIsSubmitting(false);
  };

  // ยืนยันการลบเส้นทางออกจาก Supabase
  const handleDeleteRoute = async () => {
    if (!deletingRoute) return;

    setIsDeleting(true);

    // ปลดเส้นทางออกจากรถที่ผูกกับสายนี้อยู่ก่อน เพื่อป้องกันติด Foreign Key
    await supabase
      .from("vehicles")
      .update({ routeId: null })
      .eq("routeId", deletingRoute.id);

    const { error } = await supabase
      .from("routes")
      .delete()
      .eq("id", deletingRoute.id);

    if (!error) {
      setRoutes((prev) => prev.filter((r) => r.id !== deletingRoute.id));
      setDeletingRoute(null);
    } else {
      console.error("Error deleting route:", error);
      alert(`ไม่สามารถลบเส้นทางได้: ${error.message}`);
    }
    setIsDeleting(false);
  };

  // กดสลับสถานะ Active / Inactive
  const toggleRouteStatus = async (id: number, currentStatus: boolean) => {
    setUpdatingId(id);
    const newStatus = !currentStatus;

    const { error } = await supabase
      .from("routes")
      .update({ isActive: newStatus, updatedAt: new Date().toISOString() })
      .eq("id", id);

    if (!error) {
      setRoutes((prev) =>
        prev.map((r) => (r.id === id ? { ...r, isActive: newStatus } : r))
      );
    } else {
      console.error("Error updating status:", error);
      alert("ไม่สามารถเปลี่ยนสถานะเส้นทางได้ กรุณาลองใหม่อีกครั้ง");
    }
    setUpdatingId(null);
  };

  const filteredRoutes = routes.filter(
    (r) =>
      r.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.code?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen w-full bg-slate-50 p-6 space-y-6">
      {/* ส่วนหัว (Header) */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl hidden sm:block">
            <RouteIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Routes</h1>
            <p className="text-slate-500 text-sm mt-1">Manage shuttle routes and paths</p>
          </div>
        </div>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl transition-all duration-200 font-semibold text-sm shadow-sm hover:shadow-md hover:shadow-emerald-600/20 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Route
        </button>
      </div>

      {/* ส่วนเนื้อหาหลัก (Main Content & Table) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
        {/* แถบค้นหา (Search Bar) */}
        <div className="p-5 border-b border-slate-100 bg-white">
          <div className="relative max-w-md">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="w-5 h-5 text-slate-400" />
            </div>
            <input
              type="text"
              placeholder="Search by route name or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all text-sm text-slate-800 placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* ตารางข้อมูล (Table) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50/80 text-slate-500 text-xs uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-4">Color</th>
                <th className="px-6 py-4">Code</th>
                <th className="px-6 py-4">Route Name</th>
                <th className="px-6 py-4">Description</th>
                <th className="px-6 py-4">Map Path</th>
                <th className="px-6 py-4 text-center">Status (คลิกเพื่อเปลี่ยน)</th>
                <th className="px-6 py-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                      กำลังโหลดข้อมูลเส้นทาง...
                    </div>
                  </td>
                </tr>
              ) : filteredRoutes.length > 0 ? (
                filteredRoutes.map((route) => {
                  const pointCount = extractLatLngsFromGeoJSON(route.path_coordinates).length;
                  return (
                    <tr key={route.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <span
                          className="inline-block w-6 h-6 rounded-lg shadow-xs border border-black/10"
                          style={{ backgroundColor: route.color || "#3b82f6" }}
                          title={route.color}
                        ></span>
                      </td>

                      <td className="px-6 py-4 font-bold text-slate-700">
                        {route.code}
                      </td>

                      <td className="px-6 py-4 font-medium text-slate-800">
                        {route.name}
                      </td>

                      <td className="px-6 py-4 text-slate-500">
                        {route.description || "-"}
                      </td>

                      <td className="px-6 py-4">
                        {pointCount > 1 ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
                            <MapPin className="w-3.5 h-3.5" />
                            วาดเส้นแล้ว ({pointCount} จุด)
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 italic">
                            ยังไม่กำหนดเส้นทาง
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => toggleRouteStatus(route.id, route.isActive)}
                          disabled={updatingId === route.id}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase border transition-all hover:scale-105 active:scale-95 ${
                            route.isActive
                              ? "bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100 cursor-pointer shadow-sm"
                              : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200 cursor-pointer shadow-sm"
                          } ${updatingId === route.id ? "opacity-70 cursor-wait" : ""}`}
                        >
                          {updatingId === route.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                route.isActive ? "bg-emerald-500" : "bg-slate-400"
                              }`}
                            ></span>
                          )}
                          {route.isActive ? "ACTIVE" : "INACTIVE"}
                        </button>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditModal(route)}
                            title="แก้ไขข้อมูลและสีเส้นทาง"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            แก้ไข
                          </button>

                          <button
                            onClick={() => setDeletingRoute(route)}
                            title="ลบเส้นทางออกจากระบบ"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 hover:border-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            ลบ
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                    ไม่พบข้อมูลเส้นทางในระบบ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* หน้าต่าง Pop-up (Modal) สำหรับเพิ่ม/แก้ไขเส้นทาง เปลี่ยนสี และคลิกลากเส้นบนแผนที่ */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl shadow-xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
            {/* หัว Modal */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                  {editingRoute ? <Pencil className="w-5 h-5" /> : <RouteIcon className="w-5 h-5" />}
                </div>
                <h2 className="text-lg font-bold text-slate-800">
                  {editingRoute ? `แก้ไขเส้นทาง ${editingRoute.name}` : "Add New Route"}
                </h2>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ฟอร์มข้อมูลเส้นทาง */}
            <form onSubmit={handleSaveRoute} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    รหัสสาย (Code) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น R03"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all text-sm text-slate-800"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    ชื่อเส้นทาง (Route Name) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น Green Line / สายหอพัก"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all text-sm text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    คำอธิบายเส้นทาง (Description)
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น วนรอบอาคารเรียนหลัก"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all text-sm text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    สถานะ (Status)
                  </label>
                  <select
                    value={isActive ? "true" : "false"}
                    onChange={(e) => setIsActive(e.target.value === "true")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all text-sm text-slate-800"
                  >
                    <option value="true">ACTIVE (เปิดใช้งาน)</option>
                    <option value="false">INACTIVE (ปิดใช้งาน)</option>
                  </select>
                </div>
              </div>

              {/* ส่วนเลือกสีเส้นทาง */}
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
                  สีเส้นทางบนแผนที่ (Route Color)
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  {PRESET_COLORS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setColor(preset.hex)}
                      title={preset.name}
                      className={`w-8 h-8 rounded-lg transition-all cursor-pointer border-2 ${
                        color.toLowerCase() === preset.hex.toLowerCase()
                          ? "scale-110 border-slate-800 shadow-sm"
                          : "border-transparent opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  ))}

                  <div className="flex items-center gap-2 ml-2 pl-3 border-l border-slate-200">
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
                      title="เลือกสีเพิ่มเติม"
                    />
                    <span className="text-xs font-mono font-semibold text-slate-600 uppercase">
                      {color}
                    </span>
                  </div>
                </div>
              </div>

              {/* ส่วนแผนที่สำหรับคลิกลากเส้นทาง */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider">
                      วาดเส้นทางบนแผนที่ (คลิกบนแผนที่เพื่อเพิ่มจุดทีละจุด)
                    </label>
                    <p className="text-xs text-slate-400">
                      พิกัดทั้งหมด:{" "}
                      <span className="font-semibold text-slate-700">{pathPoints.length} จุด</span>{" "}
                      (จุดสีเขียวคือจุดเริ่มต้น)
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPathPoints((prev) => prev.slice(0, -1))}
                      disabled={pathPoints.length === 0}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      ย้อนกลับ 1 จุด
                    </button>
                    <button
                      type="button"
                      onClick={() => setPathPoints([])}
                      disabled={pathPoints.length === 0}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ล้างเส้นทั้งหมด
                    </button>
                  </div>
                </div>

                <div className="w-full h-64 rounded-xl overflow-hidden border border-slate-200 relative z-0">
                  <div ref={drawerMapRef} className="w-full h-full" />
                </div>
              </div>

              {/* ปุ่มด้านล่าง Modal */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl text-sm font-semibold shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      กำลังบันทึก...
                    </>
                  ) : editingRoute ? (
                    <>
                      <Save className="w-4 h-4" />
                      บันทึกการแก้ไข
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      เพิ่มเส้นทางเข้าระบบ
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* หน้าต่าง Pop-up ยืนยันการลบเส้นทาง */}
      {deletingRoute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl border border-slate-100 p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-4">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">ยืนยันการลบเส้นทาง</h3>
              <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                คุณแน่ใจหรือไม่ว่าต้องการลบเส้นทาง{" "}
                <span className="font-bold text-slate-800">{deletingRoute.name}</span>{" "}
                ({deletingRoute.code}) ออกจากระบบ? การดำเนินการนี้ไม่สามารถย้อนกลับได้
              </p>
            </div>

            <div className="flex items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => setDeletingRoute(null)}
                disabled={isDeleting}
                className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleDeleteRoute}
                disabled={isDeleting}
                className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm shadow-red-600/20 transition-all cursor-pointer disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    กำลังลบ...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    ยืนยันการลบ
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}