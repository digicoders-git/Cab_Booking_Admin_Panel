import React, { useState, useEffect, useMemo } from "react";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { useFont } from "../context/FontContext";
import {
  getAllUsers, updateUser, deleteUser, toggleUserStatus, getUserRides, exportUserReportPdf
} from "../apis/user";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell,
  LineChart, Line,
  AreaChart, Area,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ComposedChart, Scatter, ScatterChart,
  RadialBarChart, RadialBar
} from 'recharts';
import {
  Eye, Trash2, RefreshCw, Edit, ToggleLeft, ToggleRight,
  Search, User, Users, Mail, Phone, Calendar, UserX,
  ChevronLeft, ChevronRight, Download, Filter, TrendingUp,
  DollarSign, Activity, PieChart as PieChartIcon, BarChart3,
  LineChart as LineChartIcon, Target, Gauge, Zap, Shield,
  MoreVertical, DownloadCloud, Printer, UserCheck, UserPlus,
  X, CheckCircle, AlertCircle, Clock, Star, MapPin, Car
} from 'lucide-react';
import Swal from "sweetalert2";
import ReviewsModal from "../components/ReviewsModal";
import AdminBookRideModal from "../components/AdminBookRideModal";
import { toast } from "sonner";
import { GoogleMap, useJsApiLoader, Marker, Autocomplete, Circle } from '@react-google-maps/api';

const LIBRARIES = ['places'];

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const toRad = x => (x * Math.PI) / 180;
  const R = 6371; // km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

const mapContainerStyle = {
  width: '100%',
  height: '100%'
};
const defaultCenter = { lat: 20.5937, lng: 78.9629 }; // India Center

// Chart Colors
const CHART_COLORS = {
  primary: '#3B82F6',
  secondary: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  purple: '#8B5CF6',
  pink: '#EC4899',
  indigo: '#6366F1',
  cyan: '#06B6D4',
  orange: '#F97316',
  teal: '#14B8A6',
  blue: '#3B82F6',
  green: '#10B981',
  yellow: '#F59E0B',
  red: '#EF4444',
  violet: '#8B5CF6'
};

// Helper Components
const StatCard = ({ icon: Icon, label, value, color, trend, subtitle }) => (
  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 hover:shadow-lg transition-all group">
    <div className="flex items-start justify-between mb-4">
      <div className={`p-3 rounded-xl bg-${color}-50 group-hover:scale-110 transition-transform`}>
        <Icon className={`text-${color}-600`} size={24} />
      </div>
      {trend && (
        <span className={`text-xs font-medium px-2 py-1 rounded-full ${trend > 0 ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'
          }`}>
          {trend > 0 ? '+' : ''}{trend}%
        </span>
      )}
    </div>
    <p className="text-2xl font-bold text-gray-900 mb-1">{value}</p>
    <p className="text-sm text-gray-500">{label}</p>
    {subtitle && <p className="text-xs text-gray-400 mt-1">{subtitle}</p>}
  </div>
);

const ChartCard = ({ title, subtitle, icon: Icon, children, action }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 hover:shadow-lg transition-all">
    <div className="flex items-center justify-between mb-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        <p className="text-sm text-gray-500">{subtitle}</p>
      </div>
      <div className="flex items-center gap-2">
        {action && (
          <button className="p-2 hover:bg-gray-100 rounded-lg">
            <MoreVertical size={16} className="text-gray-400" />
          </button>
        )}
        <div className="p-2 bg-blue-50 rounded-lg">
          <Icon className="text-blue-600" size={20} />
        </div>
      </div>
    </div>
    {children}
  </div>
);

const Field = ({ label, name, value, onChange, themeColors, borderColor, textColorSecondary, type = "text", required = false, icon: Icon }) => (
  <div className="space-y-1.5 w-full">
    <label className="text-xs font-medium flex items-center gap-1.5" style={{ color: textColorSecondary }}>
      {Icon && <Icon size={14} />}
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    <input
      type={type} name={name} value={value || ""} onChange={onChange} required={required}
      className="w-full h-11 px-4 rounded-xl border text-sm outline-none transition-all focus:ring-2 focus:ring-blue-500/20 placeholder:opacity-40"
      style={{
        backgroundColor: themeColors.background,
        borderColor: borderColor,
        color: themeColors.text
      }}
    />
  </div>
);

export default function ManageUsers() {
  const { themeColors, theme } = useTheme();
  const { admin } = useAuth();
  const { currentFont } = useFont();

  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
    libraries: LIBRARIES
  });

  // Helper for Granular Permissions
  const can = (permission) => {
    if (admin?.role === 'SuperAdmin') return true;
    return admin?.permissions?.includes(permission);
  };

  const BASE = import.meta.env.VITE_API_BASE_URL || '';
  const IMAGE_BASE_URL = BASE.replace(/\/api\/?$/, '').replace(/\/$/, '') + '/uploads/';
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [fetching, setFetching] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewing, setViewing] = useState(null);
  const [userRidesData, setUserRidesData] = useState(null);
  const [userRidesLoading, setUserRidesLoading] = useState(false);
  const [rideActiveTab, setRideActiveTab] = useState('all'); // 'all', 'city', 'package'
  const [rideStatusFilter, setRideStatusFilter] = useState('all');
  const [rideSearch, setRideSearch] = useState('');
  const [viewingImage, setViewingImage] = useState(null);
  const [isEditing, setIsEditing] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", email: "", aadhaarCard: "" });
  const [showFilters, setShowFilters] = useState(false);
  const [dateRange, setDateRange] = useState('month');
  const [selectedChart, setSelectedChart] = useState('all');
  const [expandedRows, setExpandedRows] = useState({});
  const [reviewModal, setReviewModal] = useState({ isOpen: false, targetId: null });
  const [bookRideModal, setBookRideModal] = useState({ isOpen: false, user: null });

  const handleOpenUserDetails = async (u) => {
    setViewing(u);
    setUserRidesLoading(true);
    setUserRidesData(null);
    setRideActiveTab('all');
    setRideStatusFilter('all');
    setRideSearch('');
    try {
      const res = await getUserRides(u._id);
      if (res && res.success) {
        setUserRidesData(res);
      }
    } catch (err) {
      console.error("Failed to load user rides", err);
    } finally {
      setUserRidesLoading(false);
    }
  };

  // Map Filter State
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [searchRadius, setSearchRadius] = useState(5); // km
  const [autocomplete, setAutocomplete] = useState(null);
  const [mapCenter, setMapCenter] = useState(defaultCenter);

  const [rowsPerPage, setRowsPerPage] = useState(10);

  const textColorSecondary = useMemo(() => {
    if (theme === "dark") return "rgba(255, 255, 255, 0.6)";
    return themeColors.textSecondary || "rgba(107, 114, 128, 1)";
  }, [theme, themeColors]);

  const borderColor = useMemo(() => {
    return themeColors.border || (theme === "dark" ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.05)");
  }, [theme, themeColors]);

  useEffect(() => {
    fetchUsers();
    const params = new URLSearchParams(window.location.search);
    if (params.get("success") === "true") {
      toast.success("Bulk Booking Payment Successful! Deal is now Live on Marketplace.");
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get("error")) {
      toast.error(`Payment status: ${params.get("error")}`);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const fetchUsers = async () => {
    try {
      setFetching(true);
      const res = await getAllUsers();
      const fetchedUsers = res.users || [];
      const sorted = [...fetchedUsers].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setUsers(sorted);
    } catch { setUsers([]); }
    finally { setFetching(false); }
  };

  const filteredUsers = useMemo(() => {
    let result = users.filter(u =>
      u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.phone?.includes(searchQuery)
    );

    if (selectedLocation && searchRadius) {
      result = result.filter(u => {
        if (!u.firstLocation?.latitude || !u.firstLocation?.longitude) return false;
        const dist = calculateDistance(
          selectedLocation.lat, selectedLocation.lng,
          u.firstLocation.latitude, u.firstLocation.longitude
        );
        return dist <= searchRadius;
      });
    }

    return result;
  }, [users, searchQuery, selectedLocation, searchRadius]);

  const onLoadAutocomplete = (ac) => setAutocomplete(ac);
  const onPlaceChanged = () => {
    if (autocomplete !== null) {
      const place = autocomplete.getPlace();
      if (place.geometry && place.geometry.location) {
        const lat = place.geometry.location.lat();
        const lng = place.geometry.location.lng();
        setSelectedLocation({ lat, lng });
        setMapCenter({ lat, lng });
      }
    }
  };
  const clearLocationSearch = () => {
    setSelectedLocation(null);
    setMapCenter(defaultCenter);
  };

  useEffect(() => { setCurrentPage(1); }, [searchQuery, rowsPerPage]);

  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredUsers.slice(start, start + rowsPerPage);
  }, [filteredUsers, currentPage, rowsPerPage]);

  const totalPages = Math.ceil(filteredUsers.length / rowsPerPage);

  // Advanced Statistics
  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter(u => u.isActive).length;
    const inactive = users.filter(u => !u.isActive).length;
    const recent = users.filter(u => {
      const dDate = new Date(u.createdAt);
      const now = new Date();
      return (now - dDate) / (1000 * 60 * 60 * 24) <= 7;
    }).length;
    const withPhone = users.filter(u => u.phone).length;
    const verified = users.filter(u => u.isVerified).length;
    const growth = total > 0 ? ((active - inactive) / total * 100).toFixed(1) : "0.0";
    const activeRate = total > 0 ? (active / total) * 100 : 0;
    const phoneRate = total > 0 ? (withPhone / total) * 100 : 0;
    const verifiedRate = total > 0 ? (verified / total) * 100 : 0;

    return {
      total, active, inactive, recent, withPhone, verified, growth, activeRate, phoneRate, verifiedRate
    };
  }, [users]);

  // Chart 1: User Status Distribution - Pie Chart
  const statusData = [
    { name: 'Active Users', value: stats.active, color: CHART_COLORS.green },
    { name: 'Inactive Users', value: stats.inactive, color: CHART_COLORS.red }
  ];

  // Chart 2: User Metrics - Bar Chart
  const metricsData = [
    { name: 'Total Users', value: stats.total, color: CHART_COLORS.blue },
    { name: 'Active Users', value: stats.active, color: CHART_COLORS.green },
    { name: 'With Phone', value: stats.withPhone, color: CHART_COLORS.purple },
    { name: 'Verified', value: stats.verified, color: CHART_COLORS.orange }
  ];

  // Chart 3: User Growth Trend - real monthly data from createdAt
  const growthData = useMemo(() => {
    const monthMap = {};
    users.forEach(u => {
      const d = new Date(u.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('default', { month: 'short', year: '2-digit' });
      if (!monthMap[key]) monthMap[key] = { month: label, users: 0 };
      monthMap[key].users += 1;
    });
    return Object.keys(monthMap).sort().map(k => monthMap[k]);
  }, [users]);

  // Chart 4: Registration Timeline - Area Chart
  const registrationData = users.slice(0, 8).map((u, i) => ({
    name: u.name?.substring(0, 8) || `User ${i + 1}`,
    days: Math.ceil((new Date() - new Date(u.createdAt)) / (1000 * 60 * 60 * 24))
  }));

  // Chart 5: User Health Radar
  const healthData = [
    { metric: 'Active Rate', value: (stats.active / stats.total) * 100, fullMark: 100 },
    { metric: 'Phone Rate', value: (stats.withPhone / stats.total) * 100, fullMark: 100 },
    { metric: 'Verified Rate', value: (stats.verified / stats.total) * 100, fullMark: 100 },
    { metric: 'Recent Rate', value: (stats.recent / stats.total) * 100, fullMark: 100 }
  ];

  // Chart 6: Weekly Activity - real data from createdAt
  const activityData = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const counts = Array(7).fill(0).map((_, i) => ({ day: days[i], active: 0, new: 0 }));
    const now = new Date();
    users.forEach(u => {
      const d = new Date(u.createdAt);
      const diffDays = Math.floor((now - d) / (1000 * 60 * 60 * 24));
      if (diffDays <= 6) {
        const dayIndex = d.getDay();
        counts[dayIndex].new += 1;
        if (u.isActive) counts[dayIndex].active += 1;
      }
    });
    return counts;
  }, [users]);

  // Chart 7: Top Users by Activity - Funnel
  const topUsers = [...users]
    .sort((a, b) => (b.totalBookings || 0) - (a.totalBookings || 0))
    .slice(0, 5)
    .map((u, i) => ({
      value: u.totalBookings || 0,
      name: u.name || `User ${i + 1}`,
      fill: CHART_COLORS[Object.keys(CHART_COLORS)[i % Object.keys(CHART_COLORS).length]]
    }));

  // Chart 8: Radial Progress
  const radialData = [
    { name: 'Active Rate', value: stats.activeRate, fill: CHART_COLORS.green },
    { name: 'Phone Coverage', value: stats.phoneRate, fill: CHART_COLORS.blue },
    { name: 'Verification', value: stats.verifiedRate, fill: CHART_COLORS.purple }
  ];

  const handleToggleStatus = async (id) => {
    try {
      await toggleUserStatus(id);
      fetchUsers();
      Swal.fire({
        icon: "success",
        title: "Status Updated",
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2000,
        background: themeColors.surface,
        color: themeColors.text
      });
    } catch (err) {
      Swal.fire("Error", err?.response?.data?.message || "Operation failed", "error");
    }
  };

  const handleDelete = async (id) => {
    const u = users.find(user => user._id === id);
    const res = await Swal.fire({
      title: "Delete User Account",
      text: `Are you sure you want to remove ${u?.name || "this user"} permanently?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: themeColors.danger,
      confirmButtonText: "Yes, Delete",
      background: themeColors.surface,
      color: themeColors.text
    });
    if (res.isConfirmed) {
      try {
        await deleteUser(id);
        fetchUsers();
      } catch (err) {
        Swal.fire("Error", err?.response?.data?.message || "Operation failed", "error");
      }
    }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      await updateUser(isEditing, editForm);
      Swal.fire({
        icon: "success",
        title: "User Updated",
        background: themeColors.surface,
        color: themeColors.text,
        timer: 1500,
        showConfirmButton: false
      });
      setIsEditing(null);
      fetchUsers();
    } catch (err) {
      Swal.fire("Error", err?.response?.data?.message || "Operation failed", "error");
    } finally { setLoading(false); }
  };

  const toggleRowExpansion = (id) => {
    setExpandedRows(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleDownloadPdf = async () => {
    if (!viewing || !viewing._id) return;
    toast.loading("Generating PDF from server...", { id: "pdfGen" });
    try {
      const blob = await exportUserReportPdf(viewing._id);
      if (blob) {
        const url = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `User_Report_${viewing.name.replace(/\s+/g, '_')}.pdf`);
        document.body.appendChild(link);
        link.click();
        link.parentNode.removeChild(link);
        toast.success("PDF Downloaded successfully!", { id: "pdfGen" });
      } else {
        toast.error("Failed to generate PDF from server.", { id: "pdfGen" });
      }
    } catch (err) {
      console.error("PDF download error:", err);
      toast.error("Error downloading PDF.", { id: "pdfGen" });
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className=" z-50">
        <div className="px-4 sm:px-8 mt-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div>
                <h1 className="text-base sm:text-2xl font-bold text-gray-900">User Command Center</h1>
              </div>
            </div>

            <div className="flex items-center space-x-2 sm:space-x-3">
              {/* Refresh */}
              <button
                onClick={fetchUsers}
                className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                <RefreshCw size={18} className={fetching ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* Filters */}
          {showFilters && (
            <div className="mt-4 p-4 bg-gray-50 rounded-lg grid grid-cols-1 md:grid-cols-4 gap-4">
              <input
                type="text"
                placeholder="Search users..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg col-span-2"
              />
              <select className="px-3 py-2 border border-gray-300 rounded-lg">
                <option>All Status</option>
                <option>Active Only</option>
                <option>Inactive Only</option>
              </select>
              <select className="px-3 py-2 border border-gray-300 rounded-lg">
                <option>Sort By</option>
                <option>Newest First</option>
                <option>Oldest First</option>
                <option>Name A-Z</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="px-4 sm:px-8 py-6">
        {/* Stats Cards */}
        {fetching ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 mb-8">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 animate-pulse">
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gray-200" />
                  <div className="w-10 h-5 rounded-full bg-gray-200" />
                </div>
                <div className="h-7 bg-gray-300 rounded w-16 mb-2" />
                <div className="h-3 bg-gray-200 rounded w-24 mb-1" />
                <div className="h-2 bg-gray-100 rounded w-20" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 mb-8">
            <StatCard icon={Users} label="Total Users" value={stats.total} color="blue" trend={12} subtitle="All registered users" />
            <StatCard icon={UserCheck} label="Active Users" value={stats.active} color="green" trend={8} subtitle={`${((stats.active / stats.total) * 100).toFixed(1)}% active rate`} />
            <StatCard icon={UserX} label="Inactive Users" value={stats.inactive} color="red" trend={-3} subtitle="Suspended accounts" />
            <StatCard icon={CheckCircle} label="Verified Users" value={stats.verified} color="purple" trend={15} subtitle="Email verified" />
            <StatCard icon={Calendar} label="New This Week" value={stats.recent} color="orange" trend={5} subtitle="Last 7 days" />
          </div>
        )}


        <div className="bg-white   mb-12 rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4">
            <div className="shrink-0">
              <h3 className="text-lg font-semibold text-gray-900">User Directory & Map</h3>
              <p className="text-sm text-gray-500">Manage users and view their locations</p>
            </div>
            <div className="flex flex-col lg:flex-row items-center gap-3 w-full xl:w-auto">
              {/* Location & Radius Search */}
              {isLoaded && (
                <div className="flex items-center gap-2 w-full xl:w-auto bg-gray-50 p-2 rounded-lg border border-gray-200">
                  <div className="relative w-full xl:w-80">
                    <MapPin className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <Autocomplete onLoad={onLoadAutocomplete} onPlaceChanged={onPlaceChanged}>
                      <input
                        type="text"
                        placeholder="Search location..."
                        className="w-full pl-8 pr-8 py-1.5 border border-gray-300 rounded text-sm outline-none focus:border-blue-500 bg-white"
                      />
                    </Autocomplete>
                    {selectedLocation && (
                      <button onClick={clearLocationSearch} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500">
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-xs text-gray-500 whitespace-nowrap">Radius (km):</span>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={searchRadius}
                      onChange={(e) => setSearchRadius(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-16 px-2 py-1.5 border border-gray-300 rounded text-sm outline-none focus:border-blue-500 bg-white"
                    />
                  </div>
                </div>
              )}

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input
                  type="text"
                  placeholder="Search by Name or Mobile..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <span className="px-3 py-1.5 bg-blue-100 text-blue-700 rounded-lg text-sm font-medium whitespace-nowrap">
                {filteredUsers.length} Records
              </span>
            </div>
          </div>

          <div className="w-full h-[400px] border-b border-gray-200">
            {isLoaded ? (
              <GoogleMap
                mapContainerStyle={mapContainerStyle}
                center={mapCenter}
                zoom={selectedLocation ? 11 : 4}
              >
                {selectedLocation && (
                  <Circle
                    center={selectedLocation}
                    radius={searchRadius * 1000} // meters
                    options={{
                      fillColor: CHART_COLORS.blue,
                      fillOpacity: 0.15,
                      strokeColor: CHART_COLORS.blue,
                      strokeOpacity: 0.6,
                      strokeWeight: 2,
                    }}
                  />
                )}

                {!fetching && filteredUsers.map(u => (
                  u.firstLocation?.latitude && u.firstLocation?.longitude ? (
                    <Marker
                      key={u._id}
                      position={{ lat: u.firstLocation.latitude, lng: u.firstLocation.longitude }}
                      title={`${u.name} - ${u.phone || 'No phone'}`}
                    />
                  ) : null
                ))}
              </GoogleMap>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gray-100 text-gray-500 font-medium">
                Loading Google Maps...
              </div>
            )}
          </div>

          {fetching ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    {['User', 'Contact', 'Joined', 'Location', 'Rating', 'Wallet', 'Status', 'Actions'].map((h) => (
                      <th key={h} className="py-4 px-6 text-left">
                        <div className="h-3 bg-gray-200 rounded w-16 animate-pulse" />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {[...Array(6)].map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-gray-200" />
                          <div className="space-y-1.5">
                            <div className="h-3 bg-gray-200 rounded w-28" />
                            <div className="h-2 bg-gray-100 rounded w-36" />
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6"><div className="h-3 bg-gray-200 rounded w-24" /></td>
                      <td className="py-4 px-6">
                        <div className="space-y-1.5">
                          <div className="h-3 bg-gray-200 rounded w-20" />
                          <div className="h-2 bg-gray-100 rounded w-16" />
                        </div>
                      </td>
                      <td className="py-4 px-6 text-center">
                        <div className="h-4 bg-gray-200 rounded w-12 mx-auto" />
                      </td>
                      <td className="py-4 px-6 text-center"><div className="h-4 bg-gray-200 rounded w-12 mx-auto" /></td>
                      <td className="py-4 px-6 text-center"><div className="h-4 bg-gray-200 rounded w-12 mx-auto" /></td>
                      <td className="py-4 px-6 text-center"><div className="h-6 bg-gray-100 rounded-full w-16 mx-auto" /></td>
                      <td className="py-4 px-6">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-7 h-7 bg-gray-100 rounded-lg" />
                          <div className="w-7 h-7 bg-gray-100 rounded-lg" />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-20 text-center">
              <Users size={48} className="mx-auto text-gray-300 mb-4" />
              <p className="text-gray-500">No users found</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left py-4 px-6 text-xs font-medium text-gray-500 uppercase">User</th>
                      <th className="text-left py-4 px-6 text-xs font-medium text-gray-500 uppercase">Contact</th>
                      <th className="text-left py-4 px-6 text-xs font-medium text-gray-500 uppercase">Joined</th>
                      <th className="text-center py-4 px-6 text-xs font-medium text-gray-500 uppercase">Location</th>
                      <th className="text-center py-4 px-6 text-xs font-medium text-gray-500 uppercase">Rating</th>
                      <th className="text-center py-4 px-6 text-xs font-medium text-gray-500 uppercase">Wallet</th>
                      <th className="text-center py-4 px-6 text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="text-center py-4 px-6 text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {paginatedUsers.map((u) => (
                      <React.Fragment key={u._id}>
                        <tr
                          className="hover:bg-gray-50 transition-colors cursor-pointer"
                          onClick={() => toggleRowExpansion(u._id)}
                        >
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3">
                              <div
                                className="w-10 h-10 rounded-lg bg-gradient-to-r from-blue-100 to-purple-100 flex items-center justify-center overflow-hidden border border-gray-100 cursor-pointer hover:opacity-80 transition-opacity"
                                onClick={(e) => { e.stopPropagation(); handleOpenUserDetails(u); }}
                                title="Click to view Account & Rides"
                              >
                                {u.image ? (
                                  <img
                                    src={`${IMAGE_BASE_URL}${u.image}`}
                                    alt={u.name}
                                    className="w-full h-full object-cover"
                                    onError={(e) => { e.target.parentElement.innerHTML = '<svg stroke="currentColor" fill="none" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" size="18" class="text-blue-600" height="18" width="18" xmlns="http://www.w3.org/2000/svg"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>'; }}
                                  />
                                ) : (
                                  <User size={18} className="text-blue-600" />
                                )}
                              </div>
                              <div
                                className="cursor-pointer"
                                onClick={(e) => { e.stopPropagation(); handleOpenUserDetails(u); }}
                                title="Click to view Account & Rides"
                              >
                                <p className="font-medium text-gray-900 hover:text-indigo-600 transition-colors">{u.name}</p>
                                <p className="text-xs text-gray-500">{u.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            <p className="text-sm text-gray-900">{u.phone || '—'}</p>
                            <p className="text-xs text-gray-500 mt-1">Aadhaar: {u.aadhaarCard || 'N/A'}</p>
                          </td>
                          <td className="py-4 px-6">
                            <p className="text-sm text-gray-900">{new Date(u.createdAt).toLocaleDateString()}</p>
                            <p className="text-xs text-gray-500">{Math.ceil((new Date() - new Date(u.createdAt)) / (1000 * 60 * 60 * 24))} days ago</p>
                          </td>
                          <td className="py-4 px-6 text-center">
                            {u.firstLocation?.latitude ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  window.open(`https://www.google.com/maps/search/?api=1&query=${u.firstLocation.latitude},${u.firstLocation.longitude}`, '_blank');
                                }}
                                className="flex flex-col items-center justify-center text-blue-600 hover:text-blue-800 transition-colors mx-auto"
                                title={u.firstLocation?.address || 'View on Map'}
                              >
                                <MapPin size={18} />
                                <span className="text-[10px] mt-1">View Map</span>
                              </button>
                            ) : (
                              <span className="text-xs text-gray-400">Not Available</span>
                            )}
                          </td>
                          <td className="py-4 px-6 text-center">
                            <div className="flex items-center justify-center gap-1 text-yellow-500 text-sm font-bold">
                              <Star size={14} className="fill-current" /> {u.averageRating ? Number(u.averageRating).toFixed(1) : 'N/A'}
                            </div>
                            <p className="text-[9px] text-gray-400 mt-0.5">{u.totalRatings || 0} reviews</p>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <div className="flex items-center justify-center gap-1 text-green-600 text-sm font-bold">
                              ₹{u.walletBalance || 0}
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            {can('USER_STATUS') ? (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleToggleStatus(u._id); }}
                                className={`px-3 py-1 rounded-full text-xs font-medium ${u.isActive
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-gray-100 text-gray-500'
                                  }`}
                              >
                                {u.isActive ? 'Active' : 'Inactive'}
                              </button>
                            ) : (
                              <span className={`px-3 py-1 rounded-full text-xs font-medium ${u.isActive ? 'text-green-600' : 'text-gray-500'}`}>
                                {u.isActive ? 'Active' : 'Inactive'}
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-6 text-center">
                            <div className="flex items-center justify-center gap-2">
                              {/* 🚕 Quick Book Ride for this User */}
                              {can('BOOKING_READ') && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setBookRideModal({ isOpen: true, user: u });
                                  }}
                                  className="p-1.5 bg-blue-50 hover:bg-blue-600 rounded-lg transition-colors text-blue-600 hover:text-white group flex items-center gap-1 shadow-xs border border-blue-200"
                                  title={`Book Cab for ${u.name}`}
                                >
                                  <Car size={15} />
                                  <span className="text-[10px] font-bold hidden sm:inline">Book</span>
                                </button>
                              )}

                              {can('USER_READ') && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleOpenUserDetails(u); }}
                                  className="p-1.5 hover:bg-indigo-50 rounded-lg transition-colors text-indigo-600 hover:text-indigo-800"
                                  title="View Account Details & Complete Ride History"
                                >
                                  <Eye size={16} />
                                </button>
                              )}

                              {can('USER_DELETE') && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleDelete(u._id); }}
                                  className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                  title="Delete"
                                >
                                  <Trash2 size={16} className="text-red-600" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {expandedRows[u._id] && (
                          <tr className="bg-gray-50">
                            <td colSpan="7" className="p-6">
                              <div className="grid grid-cols-2 gap-6">
                                <div>
                                  <h4 className="text-xs font-medium text-gray-500 mb-3 uppercase">Account Details</h4>
                                  <div className="space-y-2">
                                    <div className="flex justify-between">
                                      <span className="text-xs text-gray-500">User ID:</span>
                                      <span className="text-xs font-medium text-gray-900">{u._id}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-xs text-gray-500">Member Since:</span>
                                      <span className="text-xs font-medium text-gray-900">{new Date(u.createdAt).toLocaleDateString()}</span>
                                    </div>

                                  </div>
                                </div>
                                <div>
                                  <h4 className="text-xs font-medium text-gray-500 mb-3 uppercase">Activity Stats</h4>
                                  <div className="space-y-2">
                                    <div className="flex justify-between">
                                      <span className="text-xs text-gray-500">Total Bookings:</span>
                                      <span className="text-xs font-medium text-blue-600">{u.totalBookings || 0}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-xs text-gray-500">Total Spent:</span>
                                      <span className="text-xs font-medium text-gray-900">₹{(u.totalSpent || 0).toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-xs text-gray-500">Rating:</span>
                                      <span className="text-xs font-medium text-yellow-600 flex items-center gap-1">
                                        <Star size={10} className="fill-current" /> {u.averageRating || 'N/A'} ({u.totalRatings || 0})
                                      </span>
                                    </div>
                                    {u.totalRatings > 0 && (
                                      <button
                                        onClick={(e) => { e.stopPropagation(); setReviewModal({ isOpen: true, targetId: u._id }); }}
                                        className="mt-3 w-full py-1.5 bg-blue-50 text-blue-600 text-xs font-bold rounded-lg hover:bg-blue-100 transition-colors"
                                      >
                                        View All Reviews
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500">Rows per page:</span>
                  <select
                    value={rowsPerPage}
                    onChange={(e) => setRowsPerPage(Number(e.target.value))}
                    className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {[10, 20, 30, 50, 100].map(n => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  <span className="text-sm text-gray-500">
                    Showing {(currentPage - 1) * rowsPerPage + 1}–{Math.min(currentPage * rowsPerPage, filteredUsers.length)} of {filteredUsers.length}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="flex items-center gap-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft size={16} /> Previous
                  </button>
                  <span className="text-sm text-gray-500">Page {currentPage} of {totalPages}</span>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="flex items-center gap-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
        {/* Chart Selector */}
        {!fetching && (
          <div className="mb-6 flex flex-wrap gap-2">
            {['all', 'distribution', 'metrics', 'growth', 'activity'].map((type) => (
              <button
                key={type}
                onClick={() => setSelectedChart(type)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${selectedChart === type
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                  }`}
              >
                {type.charAt(0).toUpperCase() + type.slice(1)} Charts
              </button>
            ))}
          </div>
        )}

        {/* Charts Grid */}
        {fetching ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 animate-pulse">
                <div className="flex items-center justify-between mb-6">
                  <div className="space-y-2"><div className="h-4 bg-gray-200 rounded w-36" /><div className="h-3 bg-gray-100 rounded w-24" /></div>
                  <div className="w-9 h-9 bg-gray-200 rounded-lg" />
                </div>
                <div className="h-[300px] bg-gray-100 rounded-lg" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {/* Chart 1: User Status Distribution */}
            {(selectedChart === 'all' || selectedChart === 'distribution') && (
              <ChartCard title="User Status Distribution" subtitle="Active vs Inactive users" icon={PieChartIcon}>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={statusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={80}
                      outerRadius={100}
                      paddingAngle={5}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {statusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex justify-center gap-6 mt-4">
                  {statusData.map((item, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="text-sm text-gray-600">{item.name}: {item.value}</span>
                    </div>
                  ))}
                </div>
              </ChartCard>
            )}

            {/* Chart 2: User Metrics */}
            {(selectedChart === 'all' || selectedChart === 'metrics') && (
              <ChartCard title="User Metrics" subtitle="Key user indicators" icon={BarChart3}>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={metricsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                      {metricsData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            )}

            {/* Chart 3: User Growth Trend */}
            {(selectedChart === 'all' || selectedChart === 'growth') && (
              <ChartCard title="User Growth Trend" subtitle="Monthly user acquisition" icon={TrendingUp}>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={growthData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Line type="monotone" dataKey="users" stroke={CHART_COLORS.blue} strokeWidth={3} dot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
            )}

            {/* Chart 4: Registration Timeline */}
            {(selectedChart === 'all' || selectedChart === 'activity') && (
              <ChartCard title="Registration Timeline" subtitle="Days since registration" icon={Clock}>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={registrationData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="days" stroke={CHART_COLORS.purple} fill={CHART_COLORS.purple} fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>
            )}

            {/* Chart 5: User Health Radar */}
            {(selectedChart === 'all' || selectedChart === 'metrics') && (
              <ChartCard title="User Health Radar" subtitle="Multi-metric analysis" icon={Gauge}>
                <ResponsiveContainer width="100%" height={300}>
                  <RadarChart outerRadius={90} data={healthData}>
                    <PolarGrid stroke="#E5E7EB" />
                    <PolarAngleAxis dataKey="metric" />
                    <PolarRadiusAxis angle={30} />
                    <Radar name="Health" dataKey="value" stroke={CHART_COLORS.purple} fill={CHART_COLORS.purple} fillOpacity={0.3} />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </ChartCard>
            )}

            {/* Chart 6: Activity Timeline */}
            {(selectedChart === 'all' || selectedChart === 'activity') && (
              <ChartCard title="Weekly Activity" subtitle="Active vs New users" icon={Activity}>
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={activityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="day" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="active" fill={CHART_COLORS.blue} name="Active Users" />
                    <Line type="monotone" dataKey="new" stroke={CHART_COLORS.orange} name="New Users" strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartCard>
            )}

            {/* Chart 7: Top Users Funnel */}
            {(selectedChart === 'all' || selectedChart === 'metrics') && (
              <ChartCard title="Top Users by Activity" subtitle="Most active users" icon={Target}>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={topUsers} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis type="number" />
                    <YAxis type="category" dataKey="name" width={80} />
                    <Tooltip />
                    <Bar dataKey="value" radius={[0, 8, 8, 0]}>
                      {topUsers.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            )}

            {/* Chart 8: Radial Progress */}
            {(selectedChart === 'all' || selectedChart === 'metrics') && (
              <ChartCard title="Progress Indicators" subtitle="Key metrics progress" icon={Activity}>
                <ResponsiveContainer width="100%" height={300}>
                  <RadialBarChart cx="50%" cy="50%" innerRadius="20%" outerRadius="80%" barSize={20} data={radialData}>
                    <RadialBar
                      minAngle={15}
                      label={{ position: 'insideStart', fill: '#fff', fontSize: 12 }}
                      background
                      dataKey="value"
                    />
                    <Legend />
                    <Tooltip />
                  </RadialBarChart>
                </ResponsiveContainer>
              </ChartCard>
            )}
          </div>

        )}

        {/* User Table - Only Important Columns */}

      </div>

      {/* View Modal with Account Details & Complete Ride History */}
      {viewing && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4 md:p-6 overflow-y-auto">
          <div className="bg-white rounded-xl w-full max-w-5xl shadow-[0_25px_70px_rgba(0,0,0,0.5)] overflow-hidden my-auto max-h-[92vh] flex flex-col border border-gray-200 animate-in fade-in zoom-in-95 duration-200">

            {/* Header Banner with Profile & Customer Age */}
            <div className="relative bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shrink-0 shadow-sm">
              <button
                onClick={() => { setViewing(null); setUserRidesData(null); }}
                className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full transition-colors text-white"
                title="Close"
              >
                <X size={18} />
              </button>

              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5 pr-10">
                {/* User Info */}
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-white/20 shadow-md overflow-hidden bg-white/10 flex items-center justify-center shrink-0">
                    {viewing.image ? (
                      <img
                        src={`${IMAGE_BASE_URL}${viewing.image}`}
                        alt={viewing.name}
                        className="w-full h-full object-cover cursor-pointer hover:scale-105 transition-transform"
                        onClick={(e) => { e.stopPropagation(); setViewingImage(`${IMAGE_BASE_URL}${viewing.image}`); }}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          e.currentTarget.parentElement.innerHTML += '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.5"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
                        }}
                      />
                    ) : (
                      <User size={36} className="text-white/80" />
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">{viewing.name || 'User'}</h2>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${viewing.isActive ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-red-500/20 text-red-300 border border-red-500/30'
                        }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${viewing.isActive ? 'bg-emerald-400' : 'bg-red-400'}`} />
                        {viewing.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <p className="text-xs text-indigo-200/70 font-mono mt-0.5">User ID: #{viewing._id}</p>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-2 text-xs text-white/80">
                      <a href={`tel:${viewing.phone}`} className="flex items-center gap-1.5 hover:text-white transition-colors bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded-lg">
                        <Phone size={12} className="text-indigo-300" />
                        <span>{viewing.phone || 'No phone'}</span>
                      </a>
                      {viewing.email && (
                        <a href={`mailto:${viewing.email}`} className="flex items-center gap-1.5 hover:text-white transition-colors bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded-lg">
                          <Mail size={12} className="text-indigo-300" />
                          <span>{viewing.email}</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Customer Actions & Tenure Card */}
                <div className="flex flex-col gap-2 shrink-0">
                  {can('BOOKING_READ') && (
                    <button
                      onClick={() => {
                        setBookRideModal({ isOpen: true, user: viewing });
                      }}
                      className="px-4 py-2 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 transition-all hover:scale-105 active:scale-95"
                    >
                      <Car size={15} /> Book Ride for {viewing.name?.split(' ')[0] || 'User'}
                    </button>
                  )}

                  <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-xl p-3 flex flex-col min-w-[210px] shadow-sm">
                    <div className="flex items-center gap-1.5 mb-1">
                      <Clock size={13} className="text-amber-400" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Customer Tenure</span>
                    </div>
                    <p className="text-sm sm:text-base font-black text-white">
                      {userRidesData?.stats?.customerAgeText || `${Math.max(0, Math.ceil((new Date() - new Date(viewing.createdAt)) / (1000 * 60 * 60 * 24)))} Days`}
                    </p>
                    <p className="text-[10px] text-indigo-200/70 flex items-center gap-1 mt-0.5">
                      <Calendar size={10} />
                      Joined: {new Date(viewing.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                </div>
              </div>

              {/* Summary Stats Row */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-5 pt-4 border-t border-white/10">
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5 shadow-xs">
                  <span className="text-[10px] text-white/60 uppercase font-bold tracking-wider">Total Rides</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {userRidesLoading ? '...' : (userRidesData?.stats?.totalRides ?? 0)}
                  </p>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5 shadow-xs">
                  <span className="text-[10px] text-emerald-400 uppercase font-bold tracking-wider">Completed</span>
                  <p className="text-base font-black text-emerald-300 mt-0.5">
                    {userRidesLoading ? '...' : (userRidesData?.stats?.completedRides ?? 0)}
                  </p>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5 shadow-xs">
                  <span className="text-[10px] text-red-400 uppercase font-bold tracking-wider">Cancelled</span>
                  <p className="text-base font-black text-red-300 mt-0.5">
                    {userRidesLoading ? '...' : (userRidesData?.stats?.cancelledRides ?? 0)}
                  </p>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5 shadow-xs">
                  <span className="text-[10px] text-amber-400 uppercase font-bold tracking-wider">Total Spent</span>
                  <p className="text-base font-black text-amber-300 mt-0.5">
                    ₹{userRidesLoading ? '...' : (userRidesData?.stats?.totalSpent ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5 shadow-xs col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-indigo-300 uppercase font-bold tracking-wider">Wallet Balance</span>
                  <p className="text-base font-black text-white mt-0.5">
                    ₹{((userRidesData?.user?.walletBalance ?? viewing.walletBalance) || 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            {/* Ride History Section (Scrollable) */}
            <div className="p-5 sm:p-6 flex-1 overflow-y-auto bg-gray-50/50 space-y-4">
              {/* Header with Tabs & Filters */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-gray-200">
                {/* Tabs */}
                <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-lg border border-gray-200/80 shadow-xs">
                  <button
                    onClick={() => setRideActiveTab('all')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${rideActiveTab === 'all' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    All Rides ({userRidesData?.rides?.length || 0})
                  </button>
                  <button
                    onClick={() => setRideActiveTab('city')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${rideActiveTab === 'city' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    City Rides ({userRidesData?.regularRides?.length || 0})
                  </button>
                  <button
                    onClick={() => setRideActiveTab('package')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${rideActiveTab === 'package' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Package Rides ({userRidesData?.fixedRides?.length || 0})
                  </button>
                  <button
                    onClick={() => setRideActiveTab('rental')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${rideActiveTab === 'rental' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Rental Rides ({userRidesData?.rentalRides?.length || 0})
                  </button>
                  <button
                    onClick={() => setRideActiveTab('bulk')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${rideActiveTab === 'bulk' ? 'bg-white text-amber-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Bulk Rides ({userRidesData?.bulkRides?.length || 0})
                  </button>
                </div>

                {/* Filters */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {/* Search inside rides */}
                  <div className="relative flex-1 sm:w-56">
                    <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search pickup, drop, ID..."
                      value={rideSearch}
                      onChange={(e) => setRideSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-gray-300 rounded-lg shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Status Filter */}
                  <select
                    value={rideStatusFilter}
                    onChange={(e) => setRideStatusFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-gray-300 rounded-lg shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer text-gray-700"
                  >
                    <option value="all">All Status</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                    <option value="Pending">Pending / Marketplace</option>
                    <option value="Started">Started</option>
                  </select>
                </div>
              </div>

              {/* Rides List Content */}
              {userRidesLoading ? (
                <div className="py-16 text-center">
                  <RefreshCw size={28} className="animate-spin text-indigo-600 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-gray-600">Loading user ride history...</p>
                </div>
              ) : (() => {
                let ridesToShow = userRidesData?.rides || [];
                if (rideActiveTab === 'city') ridesToShow = userRidesData?.regularRides || [];
                if (rideActiveTab === 'package') ridesToShow = userRidesData?.fixedRides || [];
                if (rideActiveTab === 'rental') ridesToShow = userRidesData?.rentalRides || [];
                if (rideActiveTab === 'bulk') ridesToShow = userRidesData?.bulkRides || [];

                if (rideStatusFilter !== 'all') {
                  ridesToShow = ridesToShow.filter(r => r.status?.toLowerCase() === rideStatusFilter.toLowerCase());
                }

                if (rideSearch.trim()) {
                  const q = rideSearch.toLowerCase();
                  ridesToShow = ridesToShow.filter(r =>
                    r.pickup?.toLowerCase().includes(q) ||
                    r.drop?.toLowerCase().includes(q) ||
                    r.bookingId?.toLowerCase().includes(q) ||
                    r.driver?.name?.toLowerCase().includes(q)
                  );
                }

                if (ridesToShow.length === 0) {
                  return (
                    <div className="py-12 text-center bg-white rounded-xl border border-gray-200 shadow-xs">
                      <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3 text-gray-400">
                        <Car size={22} />
                      </div>
                      <h4 className="text-sm font-bold text-gray-800">No rides found</h4>
                      <p className="text-xs text-gray-500 mt-1">This customer has not completed any rides matching the selected filter.</p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {ridesToShow.map((ride) => {
                      const isCompleted = ride.status === 'Completed';
                      const isCancelled = ride.status === 'Cancelled';
                      const isPackage = ride.type === 'Package Ride';
                      const isRental = ride.type === 'Rental Ride';
                      const isBulk = ride.type === 'Bulk Ride';

                      return (
                        <div
                          key={ride._id}
                          className="bg-white rounded-xl p-4 sm:p-5 border border-gray-200/90 shadow-sm hover:shadow-md hover:border-indigo-300 transition-all space-y-3"
                        >
                          {/* Ride Card Header */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs text-gray-900 bg-gray-100 px-2 py-0.5 rounded-md">
                                #{ride.bookingId}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                isPackage ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                                isRental ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                                isBulk ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}>
                                {ride.type}
                              </span>
                              <span className="text-xs font-semibold text-gray-500">
                                {ride.carCategory} • {ride.rideType}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-xs text-gray-500 flex items-center gap-1">
                                <Calendar size={11} className="text-gray-400" />
                                {new Date(ride.date || ride.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                {ride.pickupTime ? ` (${ride.pickupTime})` : ` at ${new Date(ride.date || ride.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                              </span>
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${isCompleted ? 'bg-green-100 text-green-700 border border-green-200' :
                                  isCancelled ? 'bg-red-100 text-red-700 border border-red-200' :
                                    'bg-amber-100 text-amber-700 border border-amber-200'
                                }`}>
                                {ride.status}
                              </span>
                            </div>
                          </div>

                          {/* Ride Route (Pickup -> Drop) */}
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                            <div className="md:col-span-8 space-y-2">
                              <div className="flex items-start gap-2">
                                <div className="w-2.5 h-2.5 mt-1 rounded-full bg-emerald-500 shrink-0 shadow-xs ring-2 ring-emerald-100" />
                                <div className="min-w-0">
                                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Pickup</span>
                                  <p className="text-xs font-medium text-gray-800 line-clamp-1" title={ride.pickup}>{ride.pickup}</p>
                                </div>
                              </div>

                              <div className="flex items-start gap-2">
                                <div className="w-2.5 h-2.5 mt-1 rounded-full bg-rose-500 shrink-0 shadow-xs ring-2 ring-rose-100" />
                                <div className="min-w-0">
                                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Drop</span>
                                  <p className="text-xs font-medium text-gray-800 line-clamp-1" title={ride.drop}>{ride.drop}</p>
                                </div>
                              </div>
                            </div>

                            {/* Fare & Driver Column */}
                            <div className="md:col-span-4 flex md:flex-col justify-between md:justify-center items-end border-t md:border-t-0 md:border-l border-gray-100 pt-2 md:pt-0 md:pl-4">
                              <div className="text-left md:text-right">
                                <span className="text-[10px] font-bold uppercase text-gray-400">Total Fare</span>
                                <p className="text-lg font-black text-gray-900 leading-tight">
                                  ₹{Number(ride.fare || 0).toLocaleString('en-IN')}
                                </p>
                                <p className="text-[10px] text-gray-500 font-medium">
                                  {ride.paymentMethod} • <span className={ride.paymentStatus === 'Completed' ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>{ride.paymentStatus === 'Completed' ? 'Paid' : 'Pending'}</span>
                                </p>
                              </div>

                              <div className="text-right mt-1">
                                {ride.driver ? (
                                  <div className="text-xs">
                                    <span className="text-[10px] text-gray-400 block">Driver</span>
                                    <span className="font-semibold text-gray-800">{ride.driver.name}</span>
                                    <a href={`tel:${ride.driver.phone}`} className="text-[11px] text-indigo-600 hover:underline block font-medium">
                                      📞 {ride.driver.phone}
                                    </a>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-gray-400 italic">No driver assigned</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-white border-t border-gray-200 flex justify-end shrink-0 shadow-xs gap-3">
              <button
                onClick={handleDownloadPdf}
                className="flex items-center gap-1.5 px-6 py-2.5 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors shadow-sm hover:shadow-md"
                title="Export PDF"
              >
                <Download size={14} />
                <span>Export PDF</span>
              </button>
              <button
                onClick={() => { setViewing(null); setUserRidesData(null); }}
                className="px-6 py-2.5 bg-gray-900 hover:bg-black text-white rounded-lg text-xs font-bold transition-all shadow-sm hover:shadow-md"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Image Fullscreen Preview */}
      {viewingImage && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[60] p-4"
          onClick={() => setViewingImage(null)}
        >
          <div className="relative max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setViewingImage(null)}
              className="absolute -top-3 -right-3 w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-lg z-10"
            >
              <X size={16} className="text-gray-700" />
            </button>
            <img src={viewingImage} alt="Profile" className="w-full rounded-2xl shadow-2xl object-contain max-h-[80vh]" />
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {isEditing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Edit User</h2>
              <button onClick={() => setIsEditing(null)} className="p-2 hover:bg-gray-100 rounded-lg">
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <form onSubmit={saveEdit} className="p-6 space-y-6">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">Full Name *</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                  className="w-full h-11 px-4 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">Email Address *</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  required
                  className="w-full h-11 px-4 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">Aadhaar Card (Optional)</label>
                <input
                  type="text"
                  value={editForm.aadhaarCard || ""}
                  onChange={(e) => setEditForm({ ...editForm, aadhaarCard: e.target.value })}
                  className="w-full h-11 px-4 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  placeholder="Enter Aadhaar Number"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsEditing(null)}
                  className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? 'Updating...' : 'Update User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reviews Modal */}
      <ReviewsModal
        isOpen={reviewModal.isOpen}
        onClose={() => setReviewModal({ isOpen: false, targetId: null })}
        targetId={reviewModal.targetId}
        type="user"
      />

      {/* 🚕 Admin Quick Book Ride for User Modal */}
      <AdminBookRideModal
        isOpen={bookRideModal.isOpen}
        onClose={() => setBookRideModal({ isOpen: false, user: null })}
        user={bookRideModal.user}
        onBookingSuccess={() => {
          fetchUsers();
        }}
      />
    </div>
  );
}