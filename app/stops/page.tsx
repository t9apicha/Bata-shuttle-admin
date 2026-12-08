"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Search,
  MapPin,
  Loader2,
  Pencil,
  X,
  Save,
  Plus,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import "leaflet/dist/leaflet.css";

export default function StopsPage() {
  const [stops, setStops] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  // State สำหรับหน้าต่าง Pop-up (ใช้ร่วมกันทั้งเพิ่มและแก้ไขข้อมูลจุดจอด)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // State สำหรับหน้าต่าง Pop-up ยืนยันการลบจุดจอด
  const [deletingStop, setDeletingStop] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // State ฟอร์มข้อมูลจุดจอด
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [isActive, setIsActive] = useState(true);

  // Refs สำหรับแผนที่ปักหมุดใน Modal
  const pickerMapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const selectedMarkerRef = useRef<any>(null);
  const leafletLibRef = useRef<any>(null);

  useEffect(() => {
    fetchStops();
  }, []);

  async function fetchStops() {
    setIsLoading(true);
    const { data, error } = await supabase
      .from("stops")
      .select("id, code, name, description, latitude, longitude, isActive")
      .order("code");

    if (data) {
      setStops(data);
    } else if (error) {
      console.error("Error fetching stops:", error);
    }
    setIsLoading(false);
  }

  // สร้างแผนที่สำหรับคลิกปักหมุดเมื่อเปิด Modal
  useEffect(() => {
    if (!isModalOpen) return;

    let isMounted = true;

    async function initPickerMap() {
      if (!pickerMapRef.current) return;
      const L = (await import("leaflet")).default;
      if (!isMounted || !pickerMapRef.current) return;

      leafletLibRef.current = L;

      if (!mapInstanceRef.current) {
        const initialLat = parseFloat(latitude);
        const initialLng = parseFloat(longitude);
        const hasValidInitial = !isNaN(initialLat) && !isNaN(initialLng);

        const center: [number, number] = hasValidInitial
          ? [initialLat, initialLng]
          : [13.9655, 100.5865];
        const zoomLevel = hasValidInitial ? 17 : 16;

        const map = L.map(pickerMapRef.current).setView(center, zoomLevel);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap",
        }).addTo(map);

        // แสดงตำแหน่งป้ายจอดเดิมเป็นจุดอ้างอิงบนแผนที่ (ยกเว้นป้ายที่กำลังแก้ไข)
        stops.forEach((stop) => {
          if (
            stop.latitude &&
            stop.longitude &&
            (!editingStop || stop.id !== editingStop.id)
          ) {
            const refPin = L.divIcon({
              className: "ref-stop-pin",
              html: `<div style="background:#ffffff;border:2px solid #64748b;color:#334155;border-radius:9999px;padding:1px 5px;font-size:9px;font-weight:700;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,0.2);">${stop.code}</div>`,
              iconSize: [28, 18],
              iconAnchor: [14, 9],
            });
            L.marker([stop.latitude, stop.longitude], {
              icon: refPin,
              interactive: false,
            }).addTo(map);
          }
        });

        // คลิกบนแผนที่เพื่อปักหมุดและอัปเดตค่า Latitude / Longitude ทันที
        map.on("click", (e: any) => {
          const lat = e.latlng.lat.toFixed(6);
          const lng = e.latlng.lng.toFixed(6);
          setLatitude(lat);
          setLongitude(lng);
        });

        mapInstanceRef.current = map;

        setTimeout(() => {
          map.invalidateSize();
        }, 250);
      }
    }

    initPickerMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        selectedMarkerRef.current = null;
      }
    };
  }, [isModalOpen]);

  // อัปเดตตำแหน่งหมุดสีส้มบนแผนที่เมื่อคลิกเลือกจุด หรือพิมพ์ตัวเลขพิกัดเปลี่ยน
  useEffect(() => {
    const L = leafletLibRef.current;
    const map = mapInstanceRef.current;
    if (!L || !map || !isModalOpen) return;

    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);

    if (!isNaN(lat) && !isNaN(lng)) {
      if (selectedMarkerRef.current) {
        selectedMarkerRef.current.setLatLng([lat, lng]);
      } else {
        const pinIcon = L.divIcon({
          className: "selected-stop-pin",
          html: `<div style="background:#d97706;border:3px solid #ffffff;border-radius:50%;width:22px;height:22px;box-shadow:0 3px 8px rgba(0,0,0,0.45);cursor:grab;"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });

        const marker = L.marker([lat, lng], {
          icon: pinIcon,
          draggable: true,
        }).addTo(map);

        marker.bindTooltip("ลากหมุดเพื่อปรับตำแหน่ง", { direction: "top" });

        // อัปเดตพิกัดเมื่อปล่อยเมาส์หลังลากหมุด
        marker.on("dragend", (event: any) => {
          const pos = event.target.getLatLng();
          setLatitude(pos.lat.toFixed(6));
          setLongitude(pos.lng.toFixed(6));
        });

        selectedMarkerRef.current = marker;
      }
    } else if (selectedMarkerRef.current) {
      selectedMarkerRef.current.remove();
      selectedMarkerRef.current = null;
    }
  }, [latitude, longitude, isModalOpen]);

  // เปิดหน้าต่างสำหรับเพิ่มจุดจอดใหม่
  const openAddModal = () => {
    setEditingStop(null);
    setCode("");
    setName("");
    setDescription("");
    setLatitude("");
    setLongitude("");
    setIsActive(true);
    setIsModalOpen(true);
  };

  // เปิดหน้าต่างแก้ไขพร้อมดึงข้อมูลเดิมมาใส่ฟอร์มอัตโนมัติ
  const openEditModal = (stop: any) => {
    setEditingStop(stop);
    setCode(stop.code || "");
    setName(stop.name || "");
    setDescription(stop.description || "");
    setLatitude(
      stop.latitude !== null && stop.latitude !== undefined
        ? String(stop.latitude)
        : ""
    );
    setLongitude(
      stop.longitude !== null && stop.longitude !== undefined
        ? String(stop.longitude)
        : ""
    );
    setIsActive(Boolean(stop.isActive));
    setIsModalOpen(true);
  };

  // บันทึกข้อมูลจุดจอด (รองรับทั้งเพิ่มใหม่และแก้ไข)
  const handleSaveStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;

    const parsedLat = parseFloat(latitude);
    const parsedLng = parseFloat(longitude);
    if (isNaN(parsedLat) || isNaN(parsedLng)) {
      alert("กรุณาคลิกปักหมุดตำแหน่งจุดจอดบนแผนที่ หรือกรอกพิกัด Latitude / Longitude ให้ถูกต้อง");
      return;
    }

    setIsSubmitting(true);
    const payload = {
      code: code.trim(),
      name: name.trim(),
      description: description.trim() ? description.trim() : null,
      latitude: parsedLat,
      longitude: parsedLng,
      isActive: isActive,
      updatedAt: new Date().toISOString(),
    };

    if (editingStop) {
      const { error } = await supabase
        .from("stops")
        .update(payload)
        .eq("id", editingStop.id);

      if (!error) {
        await fetchStops();
        setIsModalOpen(false);
        setEditingStop(null);
      } else {
        console.error("Error updating stop:", error);
        alert(`ไม่สามารถแก้ไขข้อมูลจุดจอดได้: ${error.message}`);
      }
    } else {
      const { error } = await supabase.from("stops").insert([payload]);

      if (!error) {
        await fetchStops();
        setIsModalOpen(false);
      } else {
        console.error("Error adding stop:", error);
        alert(`ไม่สามารถเพิ่มจุดจอดได้: ${error.message}`);
      }
    }
    setIsSubmitting(false);
  };

  // ยืนยันการลบจุดจอดออกจาก Supabase
  const handleDeleteStop = async () => {
    if (!deletingStop) return;

    setIsDeleting(true);

    // ลบข้อมูลที่ผูกกับตาราง route_stops (ถ้ามี) เพื่อป้องกันติด Foreign Key
    await supabase.from("route_stops").delete().eq("stopId", deletingStop.id);

    const { error } = await supabase
      .from("stops")
      .delete()
      .eq("id", deletingStop.id);

    if (!error) {
      setStops((prev) => prev.filter((s) => s.id !== deletingStop.id));
      setDeletingStop(null);
    } else {
      console.error("Error deleting stop:", error);
      alert(`ไม่สามารถลบจุดจอดได้: ${error.message}`);
    }
    setIsDeleting(false);
  };

  // ฟังก์ชันกดสลับสถานะ Active / Inactive
  const toggleStopStatus = async (id: number, currentStatus: boolean) => {
    setUpdatingId(id);
    const newStatus = !currentStatus;

    const { error } = await supabase
      .from("stops")
      .update({ isActive: newStatus, updatedAt: new Date().toISOString() })
      .eq("id", id);

    if (!error) {
      setStops((prevStops) =>
        prevStops.map((stop) =>
          stop.id === id ? { ...stop, isActive: newStatus } : stop
        )
      );
    } else {
      console.error("Error updating status:", error);
      alert("ไม่สามารถเปลี่ยนสถานะได้ กรุณาลองใหม่อีกครั้ง");
    }
    setUpdatingId(null);
  };

  const filteredStops = stops.filter(
    (s) =>
      s.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.code?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen w-full bg-slate-50 p-6 space-y-6">
      {/* ส่วนหัว (Header) */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl hidden sm:block">
            <MapPin className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Stops</h1>
            <p className="text-slate-500 text-sm mt-1">Manage bus stops & GPS locations</p>
          </div>
        </div>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-5 py-2.5 bg-amber-600 text-white hover:bg-amber-700 rounded-xl transition-all duration-200 font-semibold text-sm shadow-sm hover:shadow-md hover:shadow-amber-600/20 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Stop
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
              placeholder="Search by stop name or code (e.g., P01)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 outline-none transition-all text-sm text-slate-800 placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* ตารางข้อมูล (Table) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50/80 text-slate-500 text-xs uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-4">Code</th>
                <th className="px-6 py-4">Stop Name</th>
                <th className="px-6 py-4 text-right">Latitude</th>
                <th className="px-6 py-4 text-right">Longitude</th>
                <th className="px-6 py-4 text-center">Status (คลิกเพื่อเปลี่ยน)</th>
                <th className="px-6 py-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                      กำลังโหลดข้อมูลจุดจอด...
                    </div>
                  </td>
                </tr>
              ) : filteredStops.length > 0 ? (
                filteredStops.map((stop) => (
                  <tr key={stop.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 font-bold text-slate-700">
                      {stop.code}
                    </td>

                    <td className="px-6 py-4 font-medium text-slate-800">
                      {stop.name}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-slate-500 text-xs">
                      {stop.latitude?.toFixed(6) || "-"}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-slate-500 text-xs">
                      {stop.longitude?.toFixed(6) || "-"}
                    </td>

                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={() => toggleStopStatus(stop.id, stop.isActive)}
                        disabled={updatingId === stop.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase border transition-all hover:scale-105 active:scale-95 ${
                          stop.isActive
                            ? "bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100 cursor-pointer shadow-sm"
                            : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200 cursor-pointer shadow-sm"
                        } ${updatingId === stop.id ? "opacity-70 cursor-wait" : ""}`}
                      >
                        {updatingId === stop.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              stop.isActive ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          ></span>
                        )}
                        {stop.isActive ? "ACTIVE" : "INACTIVE"}
                      </button>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => openEditModal(stop)}
                          title="แก้ไขข้อมูลจุดจอด"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-amber-50 hover:text-amber-700 border border-slate-200 hover:border-amber-200 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          แก้ไข
                        </button>

                        <button
                          onClick={() => setDeletingStop(stop)}
                          title="ลบจุดจอดออกจากระบบ"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 hover:border-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          ลบ
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    ไม่พบข้อมูลจุดจอดรถในระบบ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* หน้าต่าง Pop-up (Modal) สำหรับเพิ่มและแก้ไขข้อมูลจุดจอด พร้อมแผนที่จิ้มปักหมุด */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl shadow-xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
            {/* หัว Modal */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
                  {editingStop ? <Pencil className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
                </div>
                <h2 className="text-lg font-bold text-slate-800">
                  {editingStop ? `แก้ไขจุดจอด ${editingStop.code}` : "Add New Stop"}
                </h2>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ฟอร์มกรอกข้อมูล */}
            <form onSubmit={handleSaveStop} className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    รหัสป้าย *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น P15"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 outline-none transition-all text-sm text-slate-800"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    ชื่อจุดจอด (Stop Name) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น ตึก 1 อาคารอาทิตย์ อุไรรัตน์"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 outline-none transition-all text-sm text-slate-800"
                  />
                </div>
              </div>

              {/* ส่วนแผนที่สำหรับคลิกปักหมุดตำแหน่งจุดจอด */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider">
                    ปักหมุดตำแหน่งบนแผนที่ (คลิกเพื่อเลือกจุด หรือลากหมุดสีส้ม)
                  </label>
                </div>
                <div className="w-full h-60 rounded-xl overflow-hidden border border-slate-200 relative z-0">
                  <div ref={pickerMapRef} className="w-full h-full" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Latitude *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="คลิกบนแผนที่ด้านบน"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 outline-none transition-all text-sm font-mono text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Longitude *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="คลิกบนแผนที่ด้านบน"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 outline-none transition-all text-sm font-mono text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    รายละเอียดเพิ่มเติม (Description)
                  </label>
                  <input
                    type="text"
                    placeholder="ระบุรายละเอียดจุดจอด (ถ้ามี)"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 outline-none transition-all text-sm text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    สถานะ (Status)
                  </label>
                  <select
                    value={isActive ? "true" : "false"}
                    onChange={(e) => setIsActive(e.target.value === "true")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 outline-none transition-all text-sm text-slate-800"
                  >
                    <option value="true">ACTIVE (เปิดใช้งาน)</option>
                    <option value="false">INACTIVE (ปิดใช้งาน)</option>
                  </select>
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
                  className="flex items-center gap-2 px-5 py-2.5 bg-amber-600 text-white hover:bg-amber-700 rounded-xl text-sm font-semibold shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      กำลังบันทึก...
                    </>
                  ) : editingStop ? (
                    <>
                      <Save className="w-4 h-4" />
                      บันทึกการแก้ไข
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      เพิ่มจุดจอดเข้าระบบ
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* หน้าต่าง Pop-up ยืนยันการลบจุดจอด */}
      {deletingStop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl border border-slate-100 p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-4">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">ยืนยันการลบจุดจอด</h3>
              <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                คุณแน่ใจหรือไม่ว่าต้องการลบจุดจอด{" "}
                <span className="font-bold text-slate-800">{deletingStop.name}</span>{" "}
                ({deletingStop.code}) ออกจากระบบ? การดำเนินการนี้ไม่สามารถย้อนกลับได้
              </p>
            </div>

            <div className="flex items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => setDeletingStop(null)}
                disabled={isDeleting}
                className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleDeleteStop}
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