"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Search,
  Plus,
  Bus,
  Loader2,
  X,
  Pencil,
  Save,
  Trash2,
  AlertTriangle,
} from "lucide-react";

export default function VehiclesPage() {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [routesList, setRoutesList] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  // State สำหรับหน้าต่าง Pop-up (เพิ่มและแก้ไขข้อมูลรถ)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // State สำหรับหน้าต่าง Pop-up ยืนยันการลบรถ
  const [deletingVehicle, setDeletingVehicle] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // State ฟอร์มข้อมูลรถ
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [capacity, setCapacity] = useState("60");
  const [routeId, setRouteId] = useState("");
  const [status, setStatus] = useState("ACTIVE");

  useEffect(() => {
    fetchVehicles();
    fetchRoutes();
  }, []);

  async function fetchVehicles() {
    setIsLoading(true);
    const { data, error } = await supabase
      .from("vehicles")
      .select("*, routes(name, color)")
      .order("id");

    if (data) {
      setVehicles(data);
    } else if (error) {
      console.error("Error fetching vehicles:", error);
    }
    setIsLoading(false);
  }

  async function fetchRoutes() {
    const { data } = await supabase
      .from("routes")
      .select("id, name, code")
      .order("id");

    if (data) {
      setRoutesList(data);
    }
  }

  // เปิดหน้าต่างสำหรับเพิ่มรถคันใหม่
  const openAddModal = () => {
    setEditingVehicle(null);
    setName("");
    setCode("");
    setCapacity("60");
    setRouteId("");
    setStatus("ACTIVE");
    setIsModalOpen(true);
  };

  // เปิดหน้าต่างสำหรับแก้ไขข้อมูลรถคันที่เลือก
  const openEditModal = (vehicle: any) => {
    setEditingVehicle(vehicle);
    setName(vehicle.name || "");
    setCode(vehicle.code || "");
    setCapacity(vehicle.capacity ? String(vehicle.capacity) : "60");
    setRouteId(vehicle.routeId ? String(vehicle.routeId) : "");
    setStatus(vehicle.status || "ACTIVE");
    setIsModalOpen(true);
  };

  // บันทึกข้อมูล (รองรับทั้งเพิ่มใหม่และแก้ไข)
  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;

    setIsSubmitting(true);
    const payload = {
      name: name.trim(),
      code: code.trim(),
      capacity: Number(capacity) || 60,
      routeId: routeId ? Number(routeId) : null,
      status: status,
      updatedAt: new Date().toISOString(),
    };

    if (editingVehicle) {
      const { error } = await supabase
        .from("vehicles")
        .update(payload)
        .eq("id", editingVehicle.id);

      if (!error) {
        await fetchVehicles();
        setIsModalOpen(false);
        setEditingVehicle(null);
      } else {
        console.error("Error updating vehicle:", error);
        alert(`ไม่สามารถแก้ไขข้อมูลรถได้: ${error.message}`);
      }
    } else {
      const { error } = await supabase.from("vehicles").insert([payload]);

      if (!error) {
        await fetchVehicles();
        setIsModalOpen(false);
      } else {
        console.error("Error adding vehicle:", error);
        alert(`ไม่สามารถเพิ่มรถได้: ${error.message}`);
      }
    }
    setIsSubmitting(false);
  };

  // ยืนยันการลบข้อมูลรถออกจาก Supabase
  const handleDeleteVehicle = async () => {
    if (!deletingVehicle) return;

    setIsDeleting(true);
    const { error } = await supabase
      .from("vehicles")
      .delete()
      .eq("id", deletingVehicle.id);

    if (!error) {
      setVehicles((prev) => prev.filter((v) => v.id !== deletingVehicle.id));
      setDeletingVehicle(null);
    } else {
      console.error("Error deleting vehicle:", error);
      alert(`ไม่สามารถลบรถได้: ${error.message}`);
    }
    setIsDeleting(false);
  };

  // สลับสถานะ เปิดใช้งาน (ACTIVE) / ปิดใช้งาน (MAINTENANCE)
  const toggleVehicleStatus = async (id: number, currentStatus: string) => {
    setUpdatingId(id);
    const newStatus = currentStatus === "ACTIVE" ? "MAINTENANCE" : "ACTIVE";

    const { error } = await supabase
      .from("vehicles")
      .update({ status: newStatus, updatedAt: new Date().toISOString() })
      .eq("id", id);

    if (!error) {
      setVehicles((prev) =>
        prev.map((vehicle) =>
          vehicle.id === id ? { ...vehicle, status: newStatus } : vehicle
        )
      );
    } else {
      console.error("Error updating vehicle status:", error);
      alert("ไม่สามารถเปลี่ยนสถานะรถได้ กรุณาลองใหม่อีกครั้ง");
    }
    setUpdatingId(null);
  };

  const filteredVehicles = vehicles.filter(
    (v) =>
      v.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.code?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen w-full bg-slate-50 p-6 space-y-6">
      {/* ส่วนหัว (Header) */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl hidden sm:block">
            <Bus className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Vehicles</h1>
            <p className="text-slate-500 text-sm mt-1">Manage all shuttle vehicles</p>
          </div>
        </div>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white hover:bg-blue-700 rounded-xl transition-all duration-200 font-semibold text-sm shadow-sm hover:shadow-md hover:shadow-blue-600/20 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Vehicle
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
              placeholder="Search by name or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all text-sm text-slate-800 placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* ตารางข้อมูล (Table) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50/80 text-slate-500 text-xs uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-6 py-4">Name</th>
                <th className="px-6 py-4">Code</th>
                <th className="px-6 py-4">Capacity</th>
                <th className="px-6 py-4">Assigned Route</th>
                <th className="px-6 py-4 text-center">Status (คลิกเพื่อเปลี่ยน)</th>
                <th className="px-6 py-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                      กำลังโหลดข้อมูลยานพาหนะ...
                    </div>
                  </td>
                </tr>
              ) : filteredVehicles.length > 0 ? (
                filteredVehicles.map((vehicle) => {
                  const isActive = vehicle.status === "ACTIVE";
                  return (
                    <tr key={vehicle.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4 font-bold text-slate-800">
                        {vehicle.name}
                      </td>
                      <td className="px-6 py-4 text-slate-500">
                        {vehicle.code}
                      </td>
                      <td className="px-6 py-4 text-slate-500">
                        {vehicle.capacity} seats
                      </td>
                      <td className="px-6 py-4">
                        {vehicle.routes?.name ? (
                          <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: vehicle.routes?.color || "#3b82f6" }}
                            ></span>
                            {vehicle.routes.name}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => toggleVehicleStatus(vehicle.id, vehicle.status)}
                          disabled={updatingId === vehicle.id}
                          title={isActive ? "คลิกเพื่อปิดใช้งานรถ" : "คลิกเพื่อเปิดใช้งานรถ"}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase border transition-all hover:scale-105 active:scale-95 ${
                            isActive
                              ? "bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100 cursor-pointer shadow-sm"
                              : "bg-amber-50 text-amber-600 border-amber-200 hover:bg-amber-100 cursor-pointer shadow-sm"
                          } ${updatingId === vehicle.id ? "opacity-70 cursor-wait" : ""}`}
                        >
                          {updatingId === vehicle.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isActive ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            ></span>
                          )}
                          {isActive ? "ACTIVE" : "MAINTENANCE"}
                        </button>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditModal(vehicle)}
                            title="แก้ไขข้อมูลรถ"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 border border-slate-200 hover:border-blue-200 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            แก้ไข
                          </button>

                          <button
                            onClick={() => setDeletingVehicle(vehicle)}
                            title="ลบรถออกจากระบบ"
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
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    ไม่พบข้อมูลยานพาหนะในระบบ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* หน้าต่าง Pop-up (Modal) สำหรับเพิ่มและแก้ไขข้อมูลรถ */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* หัว Modal */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                  {editingVehicle ? <Pencil className="w-5 h-5" /> : <Bus className="w-5 h-5" />}
                </div>
                <h2 className="text-lg font-bold text-slate-800">
                  {editingVehicle ? `แก้ไขข้อมูล ${editingVehicle.name}` : "Add New Vehicle"}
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
            <form onSubmit={handleSaveVehicle} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  ชื่อรถ (Vehicle Name) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="เช่น Tram 005"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all text-sm text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    รหัสรถ (Code) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น TRAM-005"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all text-sm text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    จำนวนที่นั่ง (Seats) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="60"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all text-sm text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  เส้นทางเดินรถ (Assigned Route)
                </label>
                <select
                  value={routeId}
                  onChange={(e) => setRouteId(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all text-sm text-slate-800"
                >
                  <option value="">-- ยังไม่ระบุเส้นทาง (Unassigned) --</option>
                  {routesList.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.code} - {route.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  สถานะรถ (Status)
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all text-sm text-slate-800"
                >
                  <option value="ACTIVE">ACTIVE (เปิดใช้งาน)</option>
                  <option value="MAINTENANCE">MAINTENANCE (ปิดใช้งาน / ซ่อมบำรุง)</option>
                </select>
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
                  className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-sm font-semibold shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      กำลังบันทึก...
                    </>
                  ) : editingVehicle ? (
                    <>
                      <Save className="w-4 h-4" />
                      บันทึกการแก้ไข
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      เพิ่มรถเข้าระบบ
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* หน้าต่าง Pop-up ยืนยันการลบข้อมูลรถ */}
      {deletingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl border border-slate-100 p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-4">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">ยืนยันการลบข้อมูลรถ</h3>
              <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                คุณแน่ใจหรือไม่ว่าต้องการลบ{" "}
                <span className="font-bold text-slate-800">{deletingVehicle.name}</span>{" "}
                ({deletingVehicle.code}) ออกจากระบบ? การดำเนินการนี้ไม่สามารถย้อนกลับได้
              </p>
            </div>

            <div className="flex items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => setDeletingVehicle(null)}
                disabled={isDeleting}
                className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleDeleteVehicle}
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