import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Car, MapPin, Navigation, User, Phone, Wallet, ShieldCheck, 
  Clock, DollarSign, CheckCircle2, AlertCircle, Loader2, Sparkles,
  ArrowRight, ArrowLeft, Users, ChevronRight, Calculator, Edit3,
  Plus, Trash2, Package, Minus, Calendar
} from 'lucide-react';
import Swal from 'sweetalert2';
import { toast } from 'sonner';
import { createBooking, searchCabs } from '../apis/booking';
import { getAllCarCategories } from '../apis/carCategory';
import { getActiveRentalPackages, bookRentalForUser } from '../apis/rentalPackage';
import { createBulkBooking, checkAreaSurcharge } from '../apis/bulkBooking';

const AdminBookRideModal = ({ isOpen, onClose, user, onBookingSuccess }) => {
  // Step State: 1 = Route & Details, 2 = Choose Cab & Fares
  const [currentStep, setCurrentStep] = useState(1);

  const [rideType, setRideType] = useState('Private');
  const [seatsBooked, setSeatsBooked] = useState(1);
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState({ lat: null, lng: null });
  const [dropAddress, setDropAddress] = useState('');
  const [dropCoords, setDropCoords] = useState({ lat: null, lng: null });

  // Intermediate Stops State
  const [stops, setStops] = useState([]); // array of { address: '', lat: null, lng: null }

  const [distanceKm, setDistanceKm] = useState(0);
  const [estimatedTimeMin, setEstimatedTimeMin] = useState(0);
  const [categories, setCategories] = useState([]);
  const [fareOptions, setFareOptions] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [loadingFares, setLoadingFares] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Rental Packages State
  const [rentalPackages, setRentalPackages] = useState([]);
  const [selectedRentalPackage, setSelectedRentalPackage] = useState(null);
  const [loadingRentalPackages, setLoadingRentalPackages] = useState(false);

  // Helper: get future default date & time (current IST + 30 mins)
  const getDefaultBulkSchedule = () => {
    const future = new Date(Date.now() + 30 * 60 * 1000);
    const istStr = future.toLocaleString('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    // en-CA format: "2026-12-02, 15:50"
    const [datePart, timePartRaw] = istStr.split(', ');
    const timePart = (timePartRaw || '12:00').replace(/^24:/, '00:').slice(0, 5);
    return { datePart, timePart };
  };

  // Bulk Booking State
  const initialSchedule = getDefaultBulkSchedule();
  const [bulkTripType, setBulkTripType] = useState('OneWay');
  const [bulkDate, setBulkDate] = useState(initialSchedule.datePart);
  const [bulkTime, setBulkTime] = useState(initialSchedule.timePart);
  const [bulkReturnDate, setBulkReturnDate] = useState(initialSchedule.datePart);
  const [bulkDays, setBulkDays] = useState(1);
  const [bulkIsOutstation, setBulkIsOutstation] = useState(false);
  const [bulkNotes, setBulkNotes] = useState('');
  const [bulkSelectedCars, setBulkSelectedCars] = useState([]);
  const [bulkAreaMultiplier, setBulkAreaMultiplier] = useState(1);
  const [bulkEstimatedStateTax, setBulkEstimatedStateTax] = useState(0);
  const [bulkUserAdvancePct, setBulkUserAdvancePct] = useState(25);
  const [isBulkOneWayEnabled, setIsBulkOneWayEnabled] = useState(true);
  const [bulkOfferedPrice, setBulkOfferedPrice] = useState(0);
  const [bulkPaymentMode, setBulkPaymentMode] = useState('payment_link');

  // Suggestions state
  const [pickupSuggestions, setPickupSuggestions] = useState([]);
  const [dropSuggestions, setDropSuggestions] = useState([]);
  const [showPickupSuggestions, setShowPickupSuggestions] = useState(false);
  const [showDropSuggestions, setShowDropSuggestions] = useState(false);

  const pickupInputRef = useRef(null);
  const dropInputRef = useRef(null);
  const pickupAutocompleteRef = useRef(null);
  const dropAutocompleteRef = useRef(null);

  // 1. Inject high z-index style for Google's native .pac-container
  useEffect(() => {
    if (!document.getElementById("pac-modal-zindex-style")) {
      const style = document.createElement('style');
      style.id = "pac-modal-zindex-style";
      style.innerHTML = `
        .pac-container {
          z-index: 9999999 !important;
          border-radius: 12px !important;
          margin-top: 6px !important;
          box-shadow: 0 14px 35px rgba(0,0,0,0.2) !important;
          border: 1px solid #e2e8f0 !important;
          font-family: inherit !important;
        }
        .pac-item {
          padding: 8px 12px !important;
          cursor: pointer !important;
          font-size: 13px !important;
        }
        .pac-item:hover {
          background-color: #f1f5f9 !important;
        }
        .pac-item-query {
          font-size: 13px !important;
          color: #0f172a !important;
          font-weight: 600 !important;
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  // 2. Initialize data on modal open
  useEffect(() => {
    if (isOpen && user) {
      setCurrentStep(1);
      setRideType('Private');
      setSeatsBooked(1);
      setPickupAddress('');
      setDropAddress('');
      setStops([]);
      setPickupCoords({ lat: null, lng: null });
      setDropCoords({ lat: null, lng: null });
      setDistanceKm(0);
      setEstimatedTimeMin(0);
      setFareOptions([]);
      setSelectedCategory(null);
      setSelectedRentalPackage(null);
      setPaymentMethod('Cash');

      // Reset Bulk states with future default time (+30 mins IST)
      const { datePart, timePart } = getDefaultBulkSchedule();
      setBulkTripType(isBulkOneWayEnabled ? 'OneWay' : 'RoundTrip');
      setBulkDate(datePart);
      setBulkTime(timePart);
      setBulkReturnDate(datePart);
      setBulkDays(1);
      setBulkIsOutstation(false);
      setBulkNotes('');
      setBulkSelectedCars([]);
      setBulkAreaMultiplier(1);
      setBulkEstimatedStateTax(0);
      setBulkOfferedPrice(0);
      setBulkPaymentMode('payment_link');

      setPickupSuggestions([]);
      setDropSuggestions([]);
      setShowPickupSuggestions(false);
      setShowDropSuggestions(false);

      // Default pickup to user's firstLocation if available
      if (user.firstLocation?.latitude && user.firstLocation?.longitude) {
        setPickupCoords({
          lat: user.firstLocation.latitude,
          lng: user.firstLocation.longitude
        });
        setPickupAddress(user.firstLocation.address || 'User Last Known Location');
      }

      // Load Car Categories, Active Rental Packages & Bulk Settings
      loadCarCategories();
      loadRentalPackages();
      loadBulkSettings();
    }
  }, [isOpen, user]);

  // Load Bulk & Advance Settings
  const loadBulkSettings = async () => {
    try {
      const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/api\/?$/, '').replace(/\/$/, '');
      const token = localStorage.getItem('admin-token');
      const [settingsRes, bulkSettingsRes] = await Promise.allSettled([
        fetch(`${base}/api/settings`).then(r => r.json()),
        fetch(`${base}/api/admin/bulk-settings`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }).then(r => r.json())
      ]);

      if (settingsRes.status === 'fulfilled' && settingsRes.value?.success && settingsRes.value.settings) {
        const oneWayOn = settingsRes.value.settings.isBulkOneWayEnabled !== false;
        setIsBulkOneWayEnabled(oneWayOn);
        if (!oneWayOn) setBulkTripType('RoundTrip');
      }

      if (bulkSettingsRes.status === 'fulfilled' && bulkSettingsRes.value?.success && bulkSettingsRes.value.settings) {
        const pct = Number(bulkSettingsRes.value.settings.userBulkAdvancePct);
        setBulkUserAdvancePct(!isNaN(pct) && pct > 0 ? pct : 25);
      }
    } catch (err) {
      console.warn('Error fetching bulk settings:', err);
    }
  };

  // Auto-calculate Bulk Days for RoundTrip
  useEffect(() => {
    if (bulkTripType === 'RoundTrip' && bulkDate && bulkReturnDate) {
      const start = new Date(bulkDate);
      const end = new Date(bulkReturnDate);
      if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
        const diffDays = Math.max(1, Math.ceil(Math.abs(end - start) / (1000 * 60 * 60 * 24)) + 1);
        setBulkDays(diffDays);
      }
    } else if (bulkTripType === 'OneWay') {
      setBulkDays(1);
    }
  }, [bulkTripType, bulkDate, bulkReturnDate]);

  // Bulk Price Calculation Helper
  const calculateBulkCarPrice = (carItem, dist = distanceKm, tripTypeVal = bulkTripType, daysVal = bulkDays, mult = bulkAreaMultiplier) => {
    const distanceMultiplier = tripTypeVal === 'RoundTrip' ? 2 : 1;
    const catDetails = categories.find(c => c._id === carItem.id);
    const rate = Number(catDetails?.bulkBookingBasePrice || carItem.price || catDetails?.privateRatePerKm || 0);
    const minKmPerDay = catDetails?.minKmPerDay || 250;
    const driverAllowancePerDay = catDetails?.driverAllowancePerDay || 300;
    const actualKm = (Number(dist) || 0) * distanceMultiplier;

    if (tripTypeVal === 'RoundTrip') {
      const minimumKmRequired = minKmPerDay * (daysVal || 1);
      const chargeableKm = Math.max(actualKm, minimumKmRequired);
      const totalDriverAllowance = driverAllowancePerDay * (daysVal || 1);
      return Math.round(((chargeableKm * rate) + totalDriverAllowance) * (carItem.quantity || 1) * (mult || 1));
    }
    return Math.round(rate * (carItem.quantity || 1) * actualKm * (mult || 1));
  };

  const bulkSystemEstimatedPrice = bulkSelectedCars.reduce(
    (acc, car) => acc + calculateBulkCarPrice(car),
    0
  );

  // Sync default offered price whenever selected cars / route / trip type changes
  useEffect(() => {
    if (rideType === 'Bulk') {
      setBulkOfferedPrice(bulkSystemEstimatedPrice);
    }
  }, [rideType, bulkSystemEstimatedPrice]);

  const handleAddBulkCar = (cat) => {
    setBulkSelectedCars(prev => {
      const existing = prev.find(item => item.id === cat._id);
      if (existing) {
        return prev.map(item => item.id === cat._id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [
        ...prev,
        {
          id: cat._id,
          name: cat.name,
          price: cat.bulkBookingBasePrice || cat.privateRatePerKm || 0,
          quantity: 1
        }
      ];
    });
  };

  const handleRemoveBulkCar = (catId) => {
    setBulkSelectedCars(prev => {
      const existing = prev.find(item => item.id === catId);
      if (!existing) return prev;
      if (existing.quantity > 1) {
        return prev.map(item => item.id === catId ? { ...item, quantity: item.quantity - 1 } : item);
      }
      return prev.filter(item => item.id !== catId);
    });
  };

  // 3. Load Car Categories
  const loadCarCategories = async () => {
    try {
      const res = await getAllCarCategories();
      const rawCategories = res.categories || res.data || [];
      if (rawCategories.length > 0) {
        const activeCats = rawCategories.filter(c => c.isActive !== false);
        setCategories(activeCats);
      }
    } catch (err) {
      console.error('Error fetching categories:', err);
    }
  };

  // 3b. Load Active Rental Packages
  const loadRentalPackages = async () => {
    setLoadingRentalPackages(true);
    try {
      const res = await getActiveRentalPackages();
      const pkgs = res.packages || res.data || [];
      setRentalPackages(pkgs);
    } catch (err) {
      console.error('Error fetching rental packages:', err);
    } finally {
      setLoadingRentalPackages(false);
    }
  };

  // 4. Setup Google Places Autocomplete on inputs (Step 1)
  useEffect(() => {
    if (!isOpen) {
      pickupAutocompleteRef.current = null;
      dropAutocompleteRef.current = null;
      return;
    }

    if (currentStep !== 1) return;

    const timer = setTimeout(() => {
      if (window.google && window.google.maps && window.google.maps.places) {
        // Pickup Autocomplete
        if (pickupInputRef.current && !pickupAutocompleteRef.current) {
          pickupAutocompleteRef.current = new window.google.maps.places.Autocomplete(pickupInputRef.current, {
            componentRestrictions: { country: 'in' },
            fields: ['formatted_address', 'geometry', 'name']
          });

          pickupAutocompleteRef.current.addListener('place_changed', () => {
            const place = pickupAutocompleteRef.current.getPlace();
            if (place && place.geometry) {
              const lat = place.geometry.location.lat();
              const lng = place.geometry.location.lng();
              const addr = place.formatted_address || place.name || pickupInputRef.current.value;
              setPickupCoords({ lat, lng });
              setPickupAddress(addr);
              setShowPickupSuggestions(false);
            }
          });
        }

        // Drop Autocomplete
        if (dropInputRef.current && !dropAutocompleteRef.current) {
          dropAutocompleteRef.current = new window.google.maps.places.Autocomplete(dropInputRef.current, {
            componentRestrictions: { country: 'in' },
            fields: ['formatted_address', 'geometry', 'name']
          });

          dropAutocompleteRef.current.addListener('place_changed', () => {
            const place = dropAutocompleteRef.current.getPlace();
            if (place && place.geometry) {
              const lat = place.geometry.location.lat();
              const lng = place.geometry.location.lng();
              const addr = place.formatted_address || place.name || dropInputRef.current.value;
              setDropCoords({ lat, lng });
              setDropAddress(addr);
              setShowDropSuggestions(false);
            }
          });
        }
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [isOpen, currentStep]);

  // Autocomplete for intermediate stops
  const initStopAutocomplete = (index, inputEl) => {
    if (!inputEl || inputEl._hasAutocomplete || !window.google?.maps?.places) return;
    try {
      const auto = new window.google.maps.places.Autocomplete(inputEl, {
        componentRestrictions: { country: 'in' },
        fields: ['formatted_address', 'geometry', 'name']
      });
      auto.addListener('place_changed', () => {
        const place = auto.getPlace();
        if (place && place.geometry) {
          const lat = place.geometry.location.lat();
          const lng = place.geometry.location.lng();
          const addr = place.formatted_address || place.name || inputEl.value;
          setStops(prev => {
            const updated = [...prev];
            if (updated[index]) {
              updated[index] = { ...updated[index], address: addr, lat, lng };
            }
            return updated;
          });
        }
      });
      inputEl._hasAutocomplete = true;
    } catch (e) {
      console.warn('Error setting up stop autocomplete:', e);
    }
  };

  // Intermediate Stop Handlers
  const handleAddStop = () => {
    if (rideType === 'Shared') {
      Swal.fire({
        title: 'Not Allowed for Shared Rides',
        text: 'Multiple stops are only allowed for Private Rides. Please switch to Private Ride.',
        icon: 'info',
        confirmButtonColor: '#2563EB'
      });
      return;
    }
    if (stops.length >= 4) {
      Swal.fire({
        title: 'Limit Reached',
        text: 'You can add a maximum of 4 intermediate stops.',
        icon: 'warning',
        confirmButtonColor: '#2563EB'
      });
      return;
    }
    setStops(prev => [...prev, { address: '', lat: null, lng: null }]);
  };

  const handleRemoveStop = (idx) => {
    setStops(prev => prev.filter((_, i) => i !== idx));
  };

  const handleStopChange = (idx, value) => {
    setStops(prev => {
      const updated = [...prev];
      if (updated[idx]) {
        updated[idx] = { ...updated[idx], address: value, lat: null, lng: null };
      }
      return updated;
    });
  };

  // Query Realtime Suggestions
  const fetchSuggestions = (query, isPickup) => {
    if (!query || query.length < 2) {
      if (isPickup) setPickupSuggestions([]);
      else setDropSuggestions([]);
      return;
    }

    if (window.google && window.google.maps && window.google.maps.places) {
      try {
        const service = new window.google.maps.places.AutocompleteService();
        service.getPlacePredictions(
          { input: query, componentRestrictions: { country: 'in' } },
          (predictions, status) => {
            if (status === window.google.maps.places.PlacesServiceStatus.OK && predictions) {
              const formatted = predictions.map(p => ({
                description: p.description,
                mainText: p.structured_formatting?.main_text || p.description,
                placeId: p.place_id
              }));
              if (isPickup) setPickupSuggestions(formatted);
              else setDropSuggestions(formatted);
            }
          }
        );
      } catch (e) {
        console.warn('Google Places service query error:', e);
      }
    }
  };

  const handleSelectSuggestion = (place, isPickup) => {
    if (isPickup) {
      setPickupAddress(place.description);
      setShowPickupSuggestions(false);
      if (pickupInputRef.current) pickupInputRef.current.value = place.description;

      geocodeAddress(place.description, (lat, lng) => {
        setPickupCoords({ lat, lng });
      });
    } else {
      setDropAddress(place.description);
      setShowDropSuggestions(false);
      if (dropInputRef.current) dropInputRef.current.value = place.description;

      geocodeAddress(place.description, (lat, lng) => {
        setDropCoords({ lat, lng });
      });
    }
  };

  const geocodeAddress = (address, callback) => {
    if (window.google && window.google.maps) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ address, componentRestrictions: { country: 'IN' } }, (results, status) => {
        if (status === 'OK' && results[0]?.geometry) {
          const lat = results[0].geometry.location.lat();
          const lng = results[0].geometry.location.lng();
          callback(lat, lng);
        }
      });
    }
  };

  const calculateHaversine = (lat1, lon1, lat2, lon2) => {
    const toRad = x => (x * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.max(1, Math.round(R * c * 10) / 10);
  };

  const fallbackFareCalculation = (dist) => {
    const options = categories.map(cat => {
      const base = cat.baseFare || 50;
      const rate = rideType === 'Shared' 
        ? (cat.sharedRatePerSeatPerKm || cat.sharedRatePerKm || 8) 
        : (cat.privateRatePerKm || 12);
      const estFare = Math.round(base + (dist * rate) * (rideType === 'Shared' ? seatsBooked : 1));
      return {
        _id: cat._id,
        carCategoryId: cat._id,
        name: cat.name,
        fare: estFare,
        estimatedFare: estFare,
        seatCapacity: cat.seatCapacity || 4
      };
    });
    setFareOptions(options);
    if (options.length > 0 && !selectedCategory) {
      setSelectedCategory(options[0]);
    }
  };

  // Calculate distance and search cabs for Step 2 (Handles intermediate stops!)
  const calculateDistanceAndFares = async (pCoords, dCoords, activeStops = []) => {
    setLoadingFares(true);
    let dist = 5;
    let timeMin = 15;

    const validStops = activeStops.filter(s => s.address && s.address.trim());

    // If there are intermediate stops, use Google DirectionsService to calculate total driving distance
    if (validStops.length > 0 && window.google?.maps?.DirectionsService) {
      try {
        const directionsService = new window.google.maps.DirectionsService();
        const waypoints = validStops.map(s => ({
          location: (s.lat && s.lng) ? { lat: s.lat, lng: s.lng } : s.address,
          stopover: true
        }));

        const response = await new Promise((resolve, reject) => {
          directionsService.route(
            {
              origin: { lat: pCoords.lat, lng: pCoords.lng },
              destination: { lat: dCoords.lat, lng: dCoords.lng },
              waypoints,
              travelMode: window.google.maps.TravelMode.DRIVING
            },
            (res, status) => {
              if (status === 'OK') resolve(res);
              else reject(status);
            }
          );
        });

        if (response.routes?.[0]?.legs) {
          let totalMeters = 0;
          let totalSecs = 0;
          response.routes[0].legs.forEach(leg => {
            totalMeters += leg.distance.value;
            totalSecs += leg.duration.value;
          });
          dist = Math.round((totalMeters / 1000) * 10) / 10;
          timeMin = Math.round(totalSecs / 60);
        }
      } catch (e) {
        console.warn("DirectionsService with waypoints failed, using distance calculation:", e);
        // Fallback distance calculation through stops
        let totalDist = calculateHaversine(pCoords.lat, pCoords.lng, validStops[0].lat || pCoords.lat, validStops[0].lng || pCoords.lng);
        for (let i = 0; i < validStops.length - 1; i++) {
          totalDist += calculateHaversine(
            validStops[i].lat || pCoords.lat,
            validStops[i].lng || pCoords.lng,
            validStops[i+1].lat || dCoords.lat,
            validStops[i+1].lng || dCoords.lng
          );
        }
        totalDist += calculateHaversine(
          validStops[validStops.length - 1].lat || dCoords.lat,
          validStops[validStops.length - 1].lng || dCoords.lng,
          dCoords.lat,
          dCoords.lng
        );
        dist = Math.round(totalDist * 10) / 10;
        timeMin = Math.round(dist * 3);
      }
    } else if (window.google && window.google.maps) {
      // Direct Pickup -> Drop using DistanceMatrix
      try {
        const service = new window.google.maps.DistanceMatrixService();
        const response = await new Promise((resolve, reject) => {
          service.getDistanceMatrix(
            {
              origins: [{ lat: pCoords.lat, lng: pCoords.lng }],
              destinations: [{ lat: dCoords.lat, lng: dCoords.lng }],
              travelMode: window.google.maps.TravelMode.DRIVING
            },
            (res, status) => {
              if (status === 'OK') resolve(res);
              else reject(status);
            }
          );
        });

        const element = response.rows?.[0]?.elements?.[0];
        if (element && element.status === 'OK') {
          dist = Math.round((element.distance.value / 1000) * 10) / 10;
          timeMin = Math.round(element.duration.value / 60);
        } else {
          dist = calculateHaversine(pCoords.lat, pCoords.lng, dCoords.lat, dCoords.lng);
          timeMin = Math.round(dist * 3);
        }
      } catch (e) {
        dist = calculateHaversine(pCoords.lat, pCoords.lng, dCoords.lat, dCoords.lng);
        timeMin = Math.round(dist * 3);
      }
    } else {
      dist = calculateHaversine(pCoords.lat, pCoords.lng, dCoords.lat, dCoords.lng);
      timeMin = Math.round(dist * 3);
    }

    setDistanceKm(dist);
    setEstimatedTimeMin(timeMin);

    // Call backend Search Cabs API to get exact fare options
    try {
      const fareRes = await searchCabs({
        distanceKm: dist,
        rideType,
        seatsBooked: rideType === 'Shared' ? seatsBooked : 1,
        pickupAddress,
        dropAddress,
        pickupLat: pCoords.lat,
        pickupLng: pCoords.lng,
        dropLat: dCoords.lat,
        dropLng: dCoords.lng,
        isAdmin: true
      });

      if (fareRes.success && fareRes.options && fareRes.options.length > 0) {
        const formatted = fareRes.options.map(opt => ({
          ...opt,
          fare: opt.fare ?? opt.privateFare ?? opt.estimatedFare ?? opt.sharedFare ?? 0
        }));
        setFareOptions(formatted);
        
        if (!selectedCategory) {
          if (categories.length > 0) {
            setSelectedCategory(categories[0]);
          } else if (formatted.length > 0) {
            setSelectedCategory(formatted[0]);
          }
        }
      } else {
        fallbackFareCalculation(dist);
      }
    } catch (err) {
      fallbackFareCalculation(dist);
    } finally {
      setLoadingFares(false);
    }
  };

  // STEP 1 -> STEP 2 Transition
  const handleProceedToStep2 = async (e) => {
    e.preventDefault();

    if (rideType === 'Rental') {
      if (!pickupAddress) {
        return Swal.fire('Pickup Required', 'Please enter a Pickup Location for the Rental booking.', 'warning');
      }
    } else if (!pickupAddress || !dropAddress) {
      return Swal.fire('Locations Required', 'Please enter both Pickup and Destination addresses to proceed.', 'warning');
    }

    setLoadingFares(true);

    const geocodePromise = (addr, currentCoords) => {
      return new Promise((resolve) => {
        if (currentCoords.lat && currentCoords.lng) {
          resolve(currentCoords);
          return;
        }
        if (window.google?.maps?.Geocoder) {
          const geocoder = new window.google.maps.Geocoder();
          geocoder.geocode({ address: addr, componentRestrictions: { country: 'IN' } }, (results, status) => {
            if (status === 'OK' && results[0]?.geometry) {
              resolve({
                lat: results[0].geometry.location.lat(),
                lng: results[0].geometry.location.lng()
              });
            } else {
              resolve({ lat: 28.6139, lng: 77.2090 });
            }
          });
        } else {
          resolve({ lat: 28.6139, lng: 77.2090 });
        }
      });
    };

    try {
      if (rideType === 'Rental') {
        const pCoords = await geocodePromise(pickupAddress, pickupCoords);
        setPickupCoords(pCoords);

        if (rentalPackages.length === 0) {
          await loadRentalPackages();
        } else if (!selectedRentalPackage) {
          setSelectedRentalPackage(rentalPackages[0]);
        }

        if (paymentMethod === 'Wallet') {
          setPaymentMethod('Cash');
        }

        setCurrentStep(2);
        return;
      }

      const [pCoords, dCoords] = await Promise.all([
        geocodePromise(pickupAddress, pickupCoords),
        geocodePromise(dropAddress, dropCoords)
      ]);

      setPickupCoords(pCoords);
      setDropCoords(dCoords);

      if (rideType === 'Bulk') {
        if (!bulkDate || !bulkTime) {
          return Swal.fire('Schedule Required', 'Please select Pickup Date and Time for Bulk Booking.', 'warning');
        }
        const selectedPickupDt = new Date(`${bulkDate}T${bulkTime}:00+05:30`);
        if (selectedPickupDt <= new Date()) {
          return Swal.fire('Invalid Pickup Time', 'Pickup Date & Time future ka hona chahiye (past time wali booking Marketplace me show nahi hoti).', 'warning');
        }
        // Calculate distance via Google DistanceMatrix / Haversine without calling searchCabs
        let dist = 10;
        let timeMin = 20;
        if (window.google?.maps) {
          try {
            const service = new window.google.maps.DistanceMatrixService();
            const response = await new Promise((resolve, reject) => {
              service.getDistanceMatrix(
                { origins: [{ lat: pCoords.lat, lng: pCoords.lng }], destinations: [{ lat: dCoords.lat, lng: dCoords.lng }], travelMode: window.google.maps.TravelMode.DRIVING },
                (res, status) => (status === 'OK' ? resolve(res) : reject(status))
              );
            });
            const element = response.rows?.[0]?.elements?.[0];
            if (element && element.status === 'OK') {
              dist = Math.max(1, Math.round(element.distance.value / 1000));
              timeMin = Math.round(element.duration.value / 60);
            } else {
              dist = Math.round(calculateHaversine(pCoords.lat, pCoords.lng, dCoords.lat, dCoords.lng));
              timeMin = Math.round(dist * 3);
            }
          } catch {
            dist = Math.round(calculateHaversine(pCoords.lat, pCoords.lng, dCoords.lat, dCoords.lng));
            timeMin = Math.round(dist * 3);
          }
        } else {
          dist = Math.round(calculateHaversine(pCoords.lat, pCoords.lng, dCoords.lat, dCoords.lng));
          timeMin = Math.round(dist * 3);
        }
        setDistanceKm(dist);
        setEstimatedTimeMin(timeMin);

        // Fetch area surcharge & state tax if outstation
        try {
          const surRes = await checkAreaSurcharge({ latitude: pCoords.lat, longitude: pCoords.lng });
          setBulkAreaMultiplier(surRes?.multiplier || 1);
        } catch {
          setBulkAreaMultiplier(1);
        }
        if (bulkIsOutstation) {
          try {
            const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/api\/?$/, '').replace(/\/$/, '');
            const taxRes = await fetch(`${base}/api/area-pricing/check-tax?lat=${pCoords.lat}&lng=${pCoords.lng}`).then(r => r.json());
            setBulkEstimatedStateTax(taxRes?.success ? (taxRes.tax || 0) : 0);
          } catch {
            setBulkEstimatedStateTax(0);
          }
        } else {
          setBulkEstimatedStateTax(0);
        }

        // Pre-select first car category if none selected yet
        if (bulkSelectedCars.length === 0 && categories.length > 0) {
          const firstCat = categories[0];
          setBulkSelectedCars([{
            id: firstCat._id,
            name: firstCat.name,
            price: firstCat.bulkBookingBasePrice || firstCat.privateRatePerKm || 0,
            quantity: 1
          }]);
        }

        setCurrentStep(2);
        return;
      }

      // Resolve coordinates for any intermediate stops that don't have lat/lng yet
      const validStops = stops.filter(s => s.address && s.address.trim());
      const resolvedStops = await Promise.all(
        validStops.map(async (s) => {
          if (s.lat && s.lng) return s;
          const coords = await geocodePromise(s.address, { lat: null, lng: null });
          return { ...s, lat: coords.lat, lng: coords.lng };
        })
      );
      setStops(resolvedStops);

      // Calculate distance and fares through all waypoints
      await calculateDistanceAndFares(pCoords, dCoords, resolvedStops);

      // Advance to Step 2
      setCurrentStep(2);
    } catch (err) {
      console.error("Step 2 navigation error:", err);
      Swal.fire("Error", "Could not calculate route. Please check the addresses.", "error");
    } finally {
      setLoadingFares(false);
    }
  };

  // Final Booking Submit (Step 2)
  const handleBookingSubmit = async (e) => {
    e.preventDefault();

    const finalPickupLat = pickupCoords.lat || 28.6139;
    const finalPickupLng = pickupCoords.lng || 77.2090;

    if (rideType === 'Rental') {
      if (!selectedRentalPackage) {
        return Swal.fire('Error', 'Please select a Rental Package.', 'error');
      }

      const rentalPaymentMethod = paymentMethod === 'Wallet' ? 'Cash' : paymentMethod;
      const pkgCatName = selectedRentalPackage.carCategory?.name || 'Standard';

      const confirmRental = await Swal.fire({
        title: 'Confirm Rental Booking for User?',
        html: `
          <div style="text-align: left; font-size: 13px; line-height: 1.6; padding: 4px;">
            <p><strong>Passenger:</strong> ${user.name} (${user.phone || 'N/A'})</p>
            <p><strong>Rental Package:</strong> ${selectedRentalPackage.name} (${pkgCatName})</p>
            <p><strong>Limits:</strong> ${selectedRentalPackage.hours} Hrs • ${selectedRentalPackage.baseDistance} km</p>
            <p><strong>Pickup:</strong> ${pickupAddress.slice(0, 60)}${pickupAddress.length > 60 ? '...' : ''}</p>
            <p><strong>Base Package Price:</strong> <span style="color: #7C3AED; font-weight: bold; font-size: 16px;">₹${selectedRentalPackage.basePrice}</span></p>
            <p style="font-size: 11px; color: #6B7280;">Extra charges (if exceeded): ₹${selectedRentalPackage.extraKmPrice}/km • ₹${selectedRentalPackage.extraMinutePrice}/min</p>
            <p><strong>Payment Mode:</strong> ${rentalPaymentMethod}</p>
            <hr style="margin: 10px 0; border: none; border-top: 1px solid #E5E7EB;"/>
            <p style="font-size: 11px; color: #6B7280;">This rental booking will be linked to <strong>${user.name}'s</strong> account and dispatched to nearby ${pkgCatName} drivers.</p>
          </div>
        `,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Yes, Book Rental Now',
        confirmButtonColor: '#7C3AED',
        cancelButtonText: 'Cancel'
      });

      if (!confirmRental.isConfirmed) return;

      setSubmitting(true);
      try {
        const res = await bookRentalForUser({
          userId: user._id,
          packageId: selectedRentalPackage._id,
          pickupLocation: {
            address: pickupAddress,
            lat: finalPickupLat,
            lng: finalPickupLng
          },
          paymentMethod: rentalPaymentMethod
        });

        if (res.success) {
          await Swal.fire({
            icon: 'success',
            title: 'Rental Booking Created! 🚕',
            html: `
              <div style="text-align: center; font-size: 13px;">
                <p>Booking ID: <strong>${res.booking?.bookingId || '#' + (res.booking?._id || 'SUCCESS').slice(-6)}</strong></p>
                <p style="margin-top: 4px;">Start OTP: <strong style="font-size: 16px; color: #7C3AED;">${res.booking?.otp || 'N/A'}</strong></p>
                <p style="color: #10B981; font-weight: bold; margin-top: 6px;">
                  Linked to ${user.name}'s panel & rental driver matching initiated!
                </p>
              </div>
            `,
            confirmButtonColor: '#7C3AED'
          });

          if (onBookingSuccess) onBookingSuccess(res.booking);
          onClose();
        } else {
          throw new Error(res.message || 'Failed to create rental booking');
        }
      } catch (err) {
        console.error('Rental Booking Error:', err);
        Swal.fire('Booking Failed', err.message || 'Could not complete the rental booking.', 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (rideType === 'Bulk') {
      if (bulkSelectedCars.length === 0) {
        return Swal.fire('Select Cars', 'Please add at least 1 vehicle for Bulk Booking.', 'warning');
      }
      const finalOffered = Math.round(Number(bulkOfferedPrice) || 0);
      if (finalOffered <= 0) {
        return Swal.fire('Invalid Price', 'Offered price must be greater than ₹0.', 'warning');
      }

      const finalDropLat = dropCoords.lat || 28.5355;
      const finalDropLng = dropCoords.lng || 77.3910;
      const finalDist = Number(distanceKm) > 0 ? Number(distanceKm) : 10;
      const cgst = Math.round(finalOffered * 0.025);
      const sgst = Math.round(finalOffered * 0.025);
      const totalWithTax = finalOffered + cgst + sgst;
      const estimatedAdvance = Math.round(finalOffered * ((bulkUserAdvancePct || 25) / 100));
      const carSummary = bulkSelectedCars.map(c => `${c.quantity}x ${c.name}`).join(', ');

      const confirmBulk = await Swal.fire({
        title: 'Confirm Bulk Booking for User?',
        html: `
          <div style="text-align: left; font-size: 13px; line-height: 1.6; padding: 4px;">
            <p><strong>Passenger:</strong> ${user.name} (${user.phone || 'N/A'})</p>
            <p><strong>Cars:</strong> ${carSummary}</p>
            <p><strong>Trip Type:</strong> ${bulkTripType} (${bulkDays} Day${bulkDays > 1 ? 's' : ''}) ${bulkIsOutstation ? '• Outstation' : ''}</p>
            <p><strong>Schedule:</strong> ${bulkDate} at ${bulkTime}</p>
            <p><strong>Pickup:</strong> ${pickupAddress.slice(0, 45)}...</p>
            <p><strong>Drop:</strong> ${dropAddress.slice(0, 45)}...</p>
            <p><strong>Total (Incl. 5% GST):</strong> <strong>₹${totalWithTax.toLocaleString()}</strong> <span style="font-size:11px;color:#6B7280;">(Base: ₹${finalOffered.toLocaleString()})</span></p>
            <p><strong>Advance Payable (${bulkUserAdvancePct}%):</strong> <span style="color: #D97706; font-weight: bold; font-size: 15px;">₹${estimatedAdvance.toLocaleString()}</span></p>
            <p><strong>Payment Mode:</strong> ${bulkPaymentMode === 'payment_link' ? 'Razorpay Payment Link' : 'User Wallet'}</p>
          </div>
        `,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: bulkPaymentMode === 'payment_link' ? 'Generate Payment Link' : 'Confirm & Deduct Wallet',
        confirmButtonColor: '#D97706',
        cancelButtonText: 'Cancel'
      });

      if (!confirmBulk.isConfirmed) return;

      setSubmitting(true);
      try {
        const bulkPayload = {
          userId: user._id,
          customerName: user.name,
          customerPhone: user.phone || '9999999999',
          pickup: {
            address: pickupAddress,
            latitude: finalPickupLat,
            longitude: finalPickupLng
          },
          drop: {
            address: dropAddress,
            latitude: finalDropLat,
            longitude: finalDropLng
          },
          pickupDateTime: `${bulkDate}T${bulkTime || '10:00'}:00+05:30`,
          tripType: bulkTripType,
          returnDateTime: bulkTripType === 'RoundTrip' ? `${bulkReturnDate || bulkDate}T${bulkTime || '10:00'}:00+05:30` : null,
          numberOfDays: bulkDays || 1,
          totalDistance: finalDist,
          carsRequired: bulkSelectedCars.map(c => ({ category: c.id, quantity: c.quantity })),
          offeredPrice: finalOffered,
          notes: bulkNotes,
          isOutstation: bulkIsOutstation,
          paymentMode: bulkPaymentMode,
          returnRedirectPath: '/users/manage'
        };

        const res = await createBulkBooking(bulkPayload);

        if (res.success && res.paymentLinks?.web) {
          const payUrl = res.paymentLinks.web;
          const payAction = await Swal.fire({
            icon: 'success',
            title: 'Payment Link Ready! 💳',
            html: `
              <div style="text-align: left; font-size: 13px; line-height: 1.6;">
                <p><strong>Bulk Booking ID:</strong> #${String(res.bookingId || '').slice(-6).toUpperCase()}</p>
                <p><strong>Advance Amount:</strong> <span style="color:#D97706;font-weight:bold;font-size:15px;">₹${res.advanceAmount}</span></p>
                <p style="margin-top:8px;font-size:12px;color:#4B5563;">Admin khud payment kar sakta hai ya ye link customer ko WhatsApp/SMS par bhej sakta hai:</p>
                <div style="margin-top:6px;padding:8px 10px;background:#F3F4F6;border:1px solid #D1D5DB;border-radius:8px;word-break:break-all;font-family:monospace;font-size:11px;color:#1D4ED8;">
                  ${payUrl}
                </div>
              </div>
            `,
            showCancelButton: true,
            showDenyButton: true,
            confirmButtonText: 'Pay Now (Open Payment Page)',
            denyButtonText: 'Copy Payment Link',
            cancelButtonText: 'Close',
            confirmButtonColor: '#2563EB',
            denyButtonColor: '#059669'
          });

          if (onBookingSuccess) onBookingSuccess(res);

          if (payAction.isConfirmed) {
            window.location.href = payUrl;
            return;
          } else if (payAction.isDenied) {
            try {
              await navigator.clipboard.writeText(payUrl);
              toast.success('Payment link copied! Send it to customer for payment.');
            } catch {
              toast.info(`Payment Link: ${payUrl}`);
            }
          }
          onClose();
        } else if (res.success && res.walletDeducted) {
          await Swal.fire({
            icon: 'success',
            title: 'Bulk Booking Live! 📦',
            html: `
              <div style="text-align: center; font-size: 13px;">
                <p>Booking ID: <strong>#${String(res.bookingId || '').slice(-6).toUpperCase()}</strong></p>
                <p style="color: #10B981; font-weight: bold; margin-top: 6px;">
                  Advance deducted from ${user.name}'s wallet & deal published to Marketplace!
                </p>
              </div>
            `,
            confirmButtonColor: '#D97706'
          });
          if (onBookingSuccess) onBookingSuccess(res);
          onClose();
        } else if (res.success) {
          toast.success('Bulk Booking created!');
          if (onBookingSuccess) onBookingSuccess(res);
          onClose();
        } else {
          throw new Error(res.message || 'Failed to create bulk booking');
        }
      } catch (err) {
        console.error('Bulk Booking Error:', err);
        Swal.fire('Bulk Booking Failed', err.message || 'Could not create bulk booking.', 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!selectedCategory) {
      return Swal.fire('Error', 'Please select a Cab Category.', 'error');
    }

    const finalDropLat = dropCoords.lat || 28.5355;
    const finalDropLng = dropCoords.lng || 77.3910;
    const finalDist = Number(distanceKm) > 0 ? Number(distanceKm) : 5;
    const catId = String(selectedCategory._id || selectedCategory.carCategoryId || '');

    const matchedOption = fareOptions.find(o => 
      String(o.carCategoryId || o._id) === catId ||
      o.name?.trim().toLowerCase() === selectedCategory.name?.trim().toLowerCase()
    );
    const baseRate = Number(selectedCategory.baseFare) || 50;
    const numSeats = Number(seatsBooked) || 1;
    const perKmRate = rideType === 'Shared' 
      ? (Number(selectedCategory.sharedRatePerSeatPerKm) || Number(selectedCategory.sharedRatePerKm) || 8) * numSeats
      : (Number(selectedCategory.privateRatePerKm) || 12);
    const fallbackFare = Math.round(baseRate + (finalDist * perKmRate));

    const rawFare = matchedOption?.fare ?? matchedOption?.privateFare ?? matchedOption?.estimatedFare ?? matchedOption?.sharedFare;
    const estimatedFare = (rawFare !== undefined && rawFare !== null && !isNaN(rawFare) && Number(rawFare) > 0)
      ? Math.round(Number(rawFare))
      : fallbackFare;

    // Filter valid stops for submission
    const formattedStops = stops
      .filter(s => s.address && s.address.trim())
      .map(s => ({
        address: s.address.trim(),
        latitude: s.lat || undefined,
        longitude: s.lng || undefined
      }));

    const confirmRes = await Swal.fire({
      title: 'Confirm Booking for User?',
      html: `
        <div style="text-align: left; font-size: 13px; line-height: 1.6; padding: 4px;">
          <p><strong>Passenger:</strong> ${user.name} (${user.phone || 'N/A'})</p>
          <p><strong>Cab Category:</strong> ${selectedCategory.name}</p>
          <p><strong>Ride Type:</strong> ${rideType} ${rideType === 'Shared' ? `(${seatsBooked} seats)` : ''}</p>
          <p><strong>Pickup:</strong> ${pickupAddress.slice(0, 45)}...</p>
          ${formattedStops.length > 0 ? `
            <div style="background: #FFFBEB; padding: 6px 10px; border-radius: 8px; border: 1px solid #FDE68A; margin: 6px 0;">
              <strong>Stops (${formattedStops.length}):</strong>
              ${formattedStops.map((s, i) => `<br/>&nbsp;&nbsp;• Stop ${i + 1}: ${s.address.slice(0, 40)}`).join('')}
            </div>
          ` : ''}
          <p><strong>Drop:</strong> ${dropAddress.slice(0, 45)}...</p>
          <p><strong>Distance:</strong> <strong>${finalDist} km</strong> (~${estimatedTimeMin} mins)</p>
          <p><strong>Calculated Trip Fare:</strong> <span style="color: #2563EB; font-weight: bold; font-size: 16px;">₹${estimatedFare}</span></p>
          <hr style="margin: 10px 0; border: none; border-top: 1px solid #E5E7EB;"/>
          <p style="font-size: 11px; color: #6B7280;">This booking will be automatically linked to <strong>${user.name}'s</strong> account and available in their Rider App / Web Portal.</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, Book Cab Now',
      confirmButtonColor: '#2563EB',
      cancelButtonText: 'Cancel'
    });

    if (!confirmRes.isConfirmed) return;

    setSubmitting(true);
    try {
      const payload = {
        userId: user._id, // Attach to target user account
        passengerName: user.name,
        passengerPhone: user.phone || '9999999999',
        rideType,
        carCategoryId: selectedCategory._id || selectedCategory.carCategoryId,
        seatsBooked: rideType === 'Shared' ? seatsBooked : 1,
        pickupAddress,
        pickupLat: finalPickupLat,
        pickupLng: finalPickupLng,
        dropAddress,
        dropLat: finalDropLat,
        dropLng: finalDropLng,
        stops: formattedStops, // Waypoint intermediate stops!
        distanceKm: finalDist,
        estimatedTimeMin,
        paymentMethod,
        isAdmin: true
      };

      const res = await createBooking(payload);

      if (res.success) {
        await Swal.fire({
          icon: 'success',
          title: 'Booking Created Successfully! 🚕',
          html: `
            <div style="text-align: center; font-size: 13px;">
              <p>Booking ID: <strong>#${(res.booking?._id || 'SUCCESS').slice(-6)}</strong></p>
              ${formattedStops.length > 0 ? `<p style="font-size: 11px; color: #6B7280; margin-top: 2px;">With ${formattedStops.length} intermediate stop(s)</p>` : ''}
              <p style="color: #10B981; font-weight: bold; margin-top: 6px;">
                Linked to ${user.name}'s panel & driver matching initiated!
              </p>
            </div>
          `,
          confirmButtonColor: '#2563EB'
        });

        if (onBookingSuccess) onBookingSuccess(res.booking);
        onClose();
      } else {
        throw new Error(res.message || 'Failed to create booking');
      }
    } catch (err) {
      console.error('Booking Error:', err);
      Swal.fire('Booking Failed', err.message || 'Could not complete the booking. Please check details.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col my-8 border border-gray-100 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center backdrop-blur-md">
              <Car size={22} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Book Ride for User</h2>
              <p className="text-xs text-blue-100">
                {currentStep === 1
                  ? (rideType === 'Rental'
                      ? 'Step 1 of 2: Set Pickup Location & Rental Mode'
                      : rideType === 'Bulk'
                      ? 'Step 1 of 2: Set Route & Bulk Schedule'
                      : 'Step 1 of 2: Set Route, Stops & Ride Type')
                  : (rideType === 'Rental'
                      ? 'Step 2 of 2: Select Rental Package & Payment'
                      : rideType === 'Bulk'
                      ? 'Step 2 of 2: Select Fleet Cars, Price & Payment Link'
                      : 'Step 2 of 2: Select Cab & Confirm Price')}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* User Card Banner */}
        <div className="bg-blue-50/70 border-b border-blue-100 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shadow-sm">
              {user.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900">{user.name}</p>
              <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5">
                <span className="flex items-center gap-1"><Phone size={11} className="text-gray-400" /> {user.phone || 'No phone'}</span>
                <span className="flex items-center gap-1"><User size={11} className="text-gray-400" /> ID: {user._id?.slice(-6)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-white px-3 py-1.5 rounded-xl border border-blue-200 shadow-xs flex items-center gap-1.5">
              <Wallet size={13} className="text-green-600" />
              <span className="text-xs text-gray-500">Wallet:</span>
              <span className="text-xs font-bold text-green-700">₹{user.walletBalance || 0}</span>
            </div>
          </div>
        </div>

        {/* Wizard Step Indicator */}
        <div className="flex items-center justify-between px-6 py-3 bg-gray-50 border-b border-gray-100 text-xs">
          <div 
            onClick={() => setCurrentStep(1)}
            className={`flex items-center gap-2 cursor-pointer font-bold ${
              currentStep === 1 ? 'text-blue-600' : 'text-emerald-600'
            }`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
              currentStep === 1 ? 'bg-blue-600 text-white' : 'bg-emerald-600 text-white'
            }`}>
              {currentStep > 1 ? '✓' : '1'}
            </span>
            <span>
              {rideType === 'Rental' ? '1. Pickup Location' : rideType === 'Bulk' ? '1. Route & Bulk Schedule' : '1. Route, Stops & Locations'}
            </span>
          </div>

          <div className="flex-1 mx-4 h-0.5 bg-gray-200">
            <div className={`h-full bg-blue-600 transition-all duration-300 ${currentStep === 2 ? 'w-full' : 'w-0'}`} />
          </div>

          <div className={`flex items-center gap-2 font-bold ${
            currentStep === 2 ? 'text-blue-600' : 'text-gray-400'
          }`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
              currentStep === 2 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
            }`}>
              2
            </span>
            <span>
              {rideType === 'Rental' ? '2. Rental Package & Confirm' : rideType === 'Bulk' ? '2. Bulk Cars & Payment Link' : '2. Cab & Calculated Fares'}
            </span>
          </div>
        </div>

        {/* ================= STEP 1: ROUTE, STOPS & SCHEDULE ================= */}
        {currentStep === 1 && (
          <form onSubmit={handleProceedToStep2} className="p-6 space-y-5 overflow-y-auto max-h-[70vh]">
            
            {/* Ride Type Selector */}
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Ride Type</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRideType('Private')}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all border ${
                    rideType === 'Private'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-200'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <Car size={16} /> Private
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRideType('Shared');
                    if (stops.length > 0) {
                      setStops([]); // Clear stops if switching to shared ride
                    }
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all border ${
                    rideType === 'Shared'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-200'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <Users size={16} /> Shared
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRideType('Rental');
                    if (stops.length > 0) setStops([]);
                    if (paymentMethod === 'Wallet') setPaymentMethod('Cash');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all border ${
                    rideType === 'Rental'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-200'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <Clock size={16} /> Rental
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRideType('Bulk');
                    if (stops.length > 0) setStops([]);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all border ${
                    rideType === 'Bulk'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-md shadow-amber-200'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <Package size={16} /> Bulk
                </button>
              </div>

              {rideType === 'Shared' && (
                <div className="mt-3 flex items-center gap-3 bg-indigo-50/70 p-3 rounded-xl border border-indigo-100">
                  <span className="text-xs font-medium text-indigo-900">Number of Seats:</span>
                  {[1, 2, 3, 4].map(num => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setSeatsBooked(num)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                        seatsBooked === num 
                          ? 'bg-indigo-600 text-white shadow-xs' 
                          : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Locations (Pickup, Add Stops, Drop) */}
            <div className="space-y-4 bg-gray-50/80 p-4 rounded-xl border border-gray-200">
              
              {/* Pickup Location */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                    <MapPin size={14} className="text-green-600" /> Pickup Location *
                  </label>
                  {user.firstLocation?.latitude && (
                    <button
                      type="button"
                      onClick={() => {
                        setPickupCoords({
                          lat: user.firstLocation.latitude,
                          lng: user.firstLocation.longitude
                        });
                        setPickupAddress(user.firstLocation.address || 'User Last Known Location');
                        if (pickupInputRef.current) {
                          pickupInputRef.current.value = user.firstLocation.address || 'User Last Known Location';
                        }
                        setShowPickupSuggestions(false);
                      }}
                      className="text-[11px] font-medium text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <Navigation size={11} /> Use User's GPS Location
                    </button>
                  )}
                </div>
                <input
                  ref={pickupInputRef}
                  type="text"
                  value={pickupAddress}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPickupAddress(val);
                    setShowPickupSuggestions(true);
                    fetchSuggestions(val, true);
                  }}
                  onFocus={() => {
                    if (pickupSuggestions.length > 0) setShowPickupSuggestions(true);
                  }}
                  placeholder="Enter pickup location (e.g. Connaught Place, Delhi)"
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all shadow-xs"
                  required
                />

                {/* Suggestions Dropdown for Pickup */}
                {showPickupSuggestions && pickupSuggestions.length > 0 && (
                  <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-52 overflow-y-auto divide-y divide-gray-100">
                    {pickupSuggestions.map((place, idx) => (
                      <div
                        key={idx}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectSuggestion(place, true);
                        }}
                        className="p-3 hover:bg-blue-50 cursor-pointer flex items-center gap-2.5 text-xs text-gray-800 transition-colors"
                      >
                        <MapPin size={14} className="text-green-600 shrink-0" />
                        <span className="truncate">{place.description}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Intermediate Stops & Drop Destination (Hidden for Rental Rides) */}
              {rideType !== 'Rental' && (
                <>
                  {/* Intermediate Stops (Waypoints) */}
                  {stops.length > 0 && (
                    <div className="space-y-3 pl-3 border-l-2 border-dashed border-amber-300 my-2">
                      {stops.map((stop, idx) => (
                        <div 
                          key={idx} 
                          className="bg-white p-3 rounded-xl border border-amber-200 shadow-2xs space-y-1.5 animate-in fade-in slide-in-from-top-1 duration-150"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                              <span className="w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px] font-black">
                                {idx + 1}
                              </span>
                              Stop {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveStop(idx)}
                              className="text-xs font-semibold text-red-500 hover:text-red-700 hover:bg-red-50 px-2 py-0.5 rounded-md flex items-center gap-1 transition-colors"
                              title="Remove this stop"
                            >
                              <Trash2 size={12} /> Remove
                            </button>
                          </div>
                          <input
                            ref={(el) => initStopAutocomplete(idx, el)}
                            type="text"
                            value={stop.address}
                            onChange={(e) => handleStopChange(idx, e.target.value)}
                            placeholder={`Enter stop ${idx + 1} address (e.g. Market, Metro Station)...`}
                            className="w-full bg-amber-50/20 border border-gray-300 rounded-lg px-3 py-2 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition-all"
                            required
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Stop Button Bar (Private rides only) */}
                  {rideType === 'Private' ? (
                    <div className="flex items-center justify-between pt-1">
                      <div className="text-[11px] text-gray-500">
                        {stops.length > 0 ? `${stops.length} stop(s) added` : 'Need a stop in between?'}
                      </div>
                      {stops.length < 4 && (
                        <button
                          type="button"
                          onClick={handleAddStop}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-2xs transition-all hover:scale-105 active:scale-95"
                        >
                          <Plus size={13} /> + Add Stop
                        </button>
                      )}
                    </div>
                  ) : rideType === 'Shared' ? (
                    <div className="text-[11px] text-gray-400 italic">
                      * Intermediate stops are only available for Private rides.
                    </div>
                  ) : null}

                  {/* Drop Destination */}
                  <div className="relative">
                    <label className="block text-xs font-bold text-gray-700 mb-1.5 flex items-center gap-1.5">
                      <MapPin size={14} className="text-red-600" /> Destination / Drop Location *
                    </label>
                    <input
                      ref={dropInputRef}
                      type="text"
                      value={dropAddress}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDropAddress(val);
                        setShowDropSuggestions(true);
                        fetchSuggestions(val, false);
                      }}
                      onFocus={() => {
                        if (dropSuggestions.length > 0) setShowDropSuggestions(true);
                      }}
                      placeholder="Enter drop destination (e.g. Sector 62, Noida)"
                      className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all shadow-xs"
                      required
                    />

                    {/* Suggestions Dropdown for Drop */}
                    {showDropSuggestions && dropSuggestions.length > 0 && (
                      <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-52 overflow-y-auto divide-y divide-gray-100">
                        {dropSuggestions.map((place, idx) => (
                          <div
                            key={idx}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSuggestion(place, false);
                            }}
                            className="p-3 hover:bg-blue-50 cursor-pointer flex items-center gap-2.5 text-xs text-gray-800 transition-colors"
                          >
                            <MapPin size={14} className="text-red-600 shrink-0" />
                            <span className="truncate">{place.description}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Bulk Booking Schedule & Options (Step 1) */}
            {rideType === 'Bulk' && (
              <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Calendar size={14} className="text-amber-600" /> Bulk Journey Schedule
                  </span>
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkIsOutstation}
                      onChange={(e) => setBulkIsOutstation(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded border-gray-300"
                    />
                    Outstation Ride
                  </label>
                </div>

                <div className={`grid ${isBulkOneWayEnabled ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                  {isBulkOneWayEnabled && (
                    <button
                      type="button"
                      onClick={() => { setBulkTripType('OneWay'); setBulkDays(1); }}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                        bulkTripType === 'OneWay'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-amber-50'
                      }`}
                    >
                      One Way
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setBulkTripType('RoundTrip')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      bulkTripType === 'RoundTrip'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-amber-50'
                    }`}
                  >
                    Round Trip {bulkTripType === 'RoundTrip' ? `(${bulkDays} Day${bulkDays > 1 ? 's' : ''})` : ''}
                  </button>
                </div>

                <div className={`grid grid-cols-2 ${bulkTripType === 'RoundTrip' ? 'sm:grid-cols-3' : ''} gap-3`}>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Pickup Date *</label>
                    <input
                      type="date"
                      value={bulkDate}
                      min={new Date().toISOString().split('T')[0]}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBulkDate(val);
                        if (bulkReturnDate < val) setBulkReturnDate(val);
                      }}
                      className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs font-semibold text-gray-800"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Pickup Time *</label>
                    <input
                      type="time"
                      value={bulkTime}
                      onChange={(e) => setBulkTime(e.target.value)}
                      className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs font-semibold text-gray-800"
                      required
                    />
                  </div>
                  {bulkTripType === 'RoundTrip' && (
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[11px] font-bold text-gray-600 mb-1">Return Date *</label>
                      <input
                        type="date"
                        value={bulkReturnDate}
                        min={bulkDate || new Date().toISOString().split('T')[0]}
                        onChange={(e) => setBulkReturnDate(e.target.value)}
                        className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs font-semibold text-gray-800"
                        required
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">Notes for Fleet Owners (Optional)</label>
                  <input
                    type="text"
                    value={bulkNotes}
                    onChange={(e) => setBulkNotes(e.target.value)}
                    placeholder="e.g. Wedding Barat, VIP guests, luggage space needed..."
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs text-gray-800"
                  />
                </div>
              </div>
            )}

            {/* Info Tip */}
            <div className={`p-3.5 border rounded-xl text-xs flex items-center gap-2.5 ${
              rideType === 'Rental'
                ? 'bg-purple-50/70 border-purple-200 text-purple-900'
                : rideType === 'Bulk'
                ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                : 'bg-blue-50/70 border-blue-200 text-blue-900'
            }`}>
              <Sparkles size={16} className={`${rideType === 'Rental' ? 'text-purple-600' : rideType === 'Bulk' ? 'text-amber-600' : 'text-blue-600'} shrink-0`} />
              <span>
                {rideType === 'Rental'
                  ? 'Rental ride ke liye sirf Pickup Location bharein — agle step me aap hourly rental package (jaise 2 Hrs - 20 KM) aur cab category select kar sakte hain.'
                  : rideType === 'Bulk'
                  ? 'Pickup, Drop aur Date bharne ke baad Next dabayein — agle step me aap multiple cars/quantity chunein aur Razorpay Payment Link generate karein.'
                  : 'Locations aur stops bharne ke baad Next dabayein — agle step me Google Maps se total distance count hokar har cab ka final price dikhega.'}
              </span>
            </div>

            {/* Action Buttons */}
            <div className="pt-4 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 border border-gray-300 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loadingFares || !pickupAddress || (rideType !== 'Rental' && !dropAddress)}
                className={`px-6 py-2.5 text-white rounded-xl text-sm font-bold shadow-md flex items-center gap-2 transition-all disabled:opacity-50 ${
                  rideType === 'Rental'
                    ? 'bg-purple-600 hover:bg-purple-700 shadow-purple-200'
                    : rideType === 'Bulk'
                    ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-200'
                    : 'bg-blue-600 hover:bg-blue-700 shadow-blue-200'
                }`}
              >
                {loadingFares ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    {rideType === 'Rental' ? 'Loading Packages...' : 'Calculating Route & Distance...'}
                  </>
                ) : (
                  <>
                    {rideType === 'Rental'
                      ? 'Next: Choose Rental Package'
                      : rideType === 'Bulk'
                      ? 'Next: Select Cars & Price'
                      : 'Next: Choose Cab & Prices'}
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>

          </form>
        )}

        {/* ================= STEP 2: CHOOSE CAB & PRICES ================= */}
        {currentStep === 2 && (
          <form onSubmit={handleBookingSubmit} className="p-6 space-y-5 overflow-y-auto max-h-[70vh]">

            {/* Route Summary Card */}
            <div className={`bg-gradient-to-r border rounded-xl p-4 ${
              rideType === 'Rental'
                ? 'from-purple-50 to-indigo-50 border-purple-200'
                : rideType === 'Bulk'
                ? 'from-amber-50 to-orange-50 border-amber-200'
                : 'from-blue-50 to-indigo-50 border-blue-200'
            }`}>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2 flex-1 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-green-500 mt-1 shrink-0" />
                    <span className="text-gray-800 font-medium line-clamp-1"><strong>Pickup:</strong> {pickupAddress}</span>
                  </div>

                  {rideType !== 'Rental' && (
                    <>
                      {/* Render Stops in Summary */}
                      {stops.filter(s => s.address).map((stop, sIdx) => (
                        <div key={sIdx} className="flex items-start gap-2 pl-2 border-l border-dashed border-amber-400">
                          <span className="w-2 h-2 rounded-full bg-amber-500 mt-1 shrink-0" />
                          <span className="text-amber-900 font-medium line-clamp-1"><strong>Stop {sIdx + 1}:</strong> {stop.address}</span>
                        </div>
                      ))}

                      <div className="flex items-start gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1 shrink-0" />
                        <span className="text-gray-800 font-medium line-clamp-1"><strong>Drop:</strong> {dropAddress}</span>
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="px-2.5 py-1 text-xs text-blue-600 hover:text-blue-800 font-bold bg-white rounded-lg border border-blue-200 flex items-center gap-1 shadow-2xs shrink-0"
                >
                  <Edit3 size={11} /> {rideType === 'Rental' ? 'Edit Pickup' : 'Edit Route'}
                </button>
              </div>

              {/* Distance & Time Pill OR Rental Summary OR Bulk Summary */}
              {rideType === 'Rental' ? (
                <div className="mt-3 pt-2.5 border-t border-purple-200/60 flex flex-wrap items-center justify-between gap-2 text-xs text-purple-900 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Clock size={13} className="text-purple-600" />
                    {selectedRentalPackage
                      ? `${selectedRentalPackage.name} (${selectedRentalPackage.hours} Hrs / ${selectedRentalPackage.baseDistance} km)`
                      : 'Select an hourly rental package below'}
                  </span>
                  <span className="text-[11px] bg-purple-600 text-white px-2 py-0.5 rounded-full">
                    Rental Ride
                  </span>
                </div>
              ) : rideType === 'Bulk' ? (
                <div className="mt-3 pt-2.5 border-t border-amber-200/60 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Navigation size={13} className="text-amber-600" /> Distance: <strong>{distanceKm} km</strong>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Calendar size={13} className="text-amber-600" /> {bulkDate} at {bulkTime}
                  </span>
                  <span className="text-[11px] bg-amber-600 text-white px-2 py-0.5 rounded-full">
                    Bulk • {bulkTripType} ({bulkDays}D)
                  </span>
                </div>
              ) : (
                <div className="mt-3 pt-2.5 border-t border-blue-200/60 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Navigation size={13} className="text-blue-600" /> Route Distance: <strong>{distanceKm} km</strong>
                    {stops.filter(s => s.address).length > 0 && (
                      <span className="text-[10px] text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-md font-bold">
                        +{stops.filter(s => s.address).length} Stop(s)
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock size={13} className="text-blue-600" /> Est. Time: <strong>~{estimatedTimeMin} mins</strong>
                  </span>
                  <span className="text-[11px] bg-blue-600 text-white px-2 py-0.5 rounded-full">
                    {rideType} Ride {rideType === 'Shared' ? `(${seatsBooked} seats)` : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Selection Grid: Rental Packages OR Bulk Cars & Price OR Cab Categories */}
            {rideType === 'Rental' ? (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <label className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock size={15} className="text-purple-600" /> Choose Rental Package *
                  </label>
                  <span className="text-[11px] text-gray-500">Click to select package</span>
                </div>

                {loadingRentalPackages ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-sm text-purple-700 bg-purple-50/40 rounded-xl border border-purple-100">
                    <Loader2 size={18} className="animate-spin" /> Loading active rental packages...
                  </div>
                ) : rentalPackages.length === 0 ? (
                  <div className="py-8 text-center bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-500">
                    No active rental packages found. Please create/activate a package in Manage Rental Packages first.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {rentalPackages.map((pkg) => {
                      const isPkgSelected = selectedRentalPackage?._id === pkg._id;
                      return (
                        <div
                          key={pkg._id}
                          onClick={() => setSelectedRentalPackage(pkg)}
                          className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                            isPkgSelected
                              ? 'border-purple-600 bg-purple-50/60 shadow-md ring-2 ring-purple-200'
                              : 'border-gray-200 bg-white hover:border-purple-300 hover:bg-gray-50/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div>
                              <span className="text-xs font-bold text-gray-900 block">{pkg.name}</span>
                              <span className="inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                                {pkg.carCategory?.name || 'Standard Cab'}
                              </span>
                            </div>
                            {isPkgSelected ? (
                              <CheckCircle2 size={16} className="text-purple-600 shrink-0" />
                            ) : (
                              <div className="w-4 h-4 rounded-full border border-gray-300 shrink-0" />
                            )}
                          </div>

                          <div className="space-y-1 pt-1 border-t border-gray-100">
                            <div className="flex items-baseline justify-between">
                              <span className="text-base font-black text-gray-900">₹{pkg.basePrice}</span>
                              <span className="text-[11px] font-semibold text-purple-700">
                                {pkg.hours} Hrs • {pkg.baseDistance} km
                              </span>
                            </div>
                            <div className="text-[10px] text-gray-500">
                              Extra: ₹{pkg.extraKmPrice}/km • ₹{pkg.extraMinutePrice}/min
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : rideType === 'Bulk' ? (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <label className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Package size={15} className="text-amber-600" /> Select Bulk Cars & Quantity *
                    </label>
                    <span className="text-[11px] text-gray-500">Use +/- to add multiple vehicles</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {categories.map((cat) => {
                      const selectedItem = bulkSelectedCars.find(c => c.id === cat._id);
                      const qty = selectedItem?.quantity || 0;
                      const rate = Number(((cat.bulkBookingBasePrice || cat.privateRatePerKm || 0) * (bulkAreaMultiplier || 1)).toFixed(2));
                      return (
                        <div
                          key={cat._id}
                          className={`p-3 rounded-xl border-2 flex items-center justify-between transition-all ${
                            qty > 0
                              ? 'border-amber-500 bg-amber-50/50 shadow-xs'
                              : 'border-gray-200 bg-white hover:border-gray-300'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-bold text-gray-900">{cat.name}</p>
                            <p className="text-[11px] text-amber-700 font-semibold">₹{rate}/km • {cat.seatCapacity || 4} seats</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleRemoveBulkCar(cat._id)}
                              className="w-7 h-7 rounded-lg bg-white border border-gray-300 flex items-center justify-center text-gray-600 hover:text-red-600 hover:border-red-300"
                            >
                              <Minus size={12} />
                            </button>
                            <span className="text-xs font-black w-5 text-center text-gray-900">{qty}</span>
                            <button
                              type="button"
                              onClick={() => handleAddBulkCar(cat)}
                              className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center hover:bg-amber-700 shadow-xs"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Offered Price & GST / Advance Breakdown */}
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700">Offered Base Fare (₹) *</label>
                      <p className="text-[10px] text-gray-500">System Estimated: ₹{bulkSystemEstimatedPrice.toLocaleString()}</p>
                    </div>
                    <input
                      type="number"
                      min="1"
                      value={bulkOfferedPrice}
                      onChange={(e) => setBulkOfferedPrice(e.target.value)}
                      className="w-36 bg-white border border-amber-300 rounded-xl px-3 py-2 text-sm font-black text-gray-900 text-right focus:outline-none focus:ring-2 focus:ring-amber-500"
                      required
                    />
                  </div>

                  {(() => {
                    const base = Math.round(Number(bulkOfferedPrice) || 0);
                    const cgst = Math.round(base * 0.025);
                    const sgst = Math.round(base * 0.025);
                    const totalInclGst = base + cgst + sgst + (bulkIsOutstation ? (bulkEstimatedStateTax * bulkSelectedCars.reduce((a, c) => a + c.quantity, 0)) : 0);
                    const advanceAmt = Math.round(base * ((bulkUserAdvancePct || 25) / 100));
                    return (
                      <div className="pt-2 border-t border-gray-200 grid grid-cols-3 gap-2 text-center">
                        <div className="bg-white p-2 rounded-lg border border-gray-200">
                          <span className="text-[10px] text-gray-500 block">GST (5%)</span>
                          <span className="text-xs font-bold text-gray-800">₹{(cgst + sgst).toLocaleString()}</span>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-gray-200">
                          <span className="text-[10px] text-gray-500 block">Total w/ GST</span>
                          <span className="text-xs font-bold text-gray-900">₹{totalInclGst.toLocaleString()}</span>
                        </div>
                        <div className="bg-amber-100/80 p-2 rounded-lg border border-amber-300">
                          <span className="text-[10px] text-amber-800 font-bold block">Advance ({bulkUserAdvancePct}%)</span>
                          <span className="text-xs font-black text-amber-900">₹{advanceAmt.toLocaleString()}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <label className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Car size={15} className="text-blue-600" /> Choose Vehicle Category *
                  </label>
                  <span className="text-[11px] text-gray-500">Click to select cab</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {categories.map((cat) => {
                    const catId = String(cat._id || cat.id || '');
                    const isSelected = selectedCategory && (
                      String(selectedCategory._id || selectedCategory.carCategoryId) === catId ||
                      selectedCategory.name?.trim().toLowerCase() === cat.name?.trim().toLowerCase()
                    );

                    const matchedOpt = fareOptions.find(o => 
                      String(o.carCategoryId || o._id) === catId ||
                      o.name?.trim().toLowerCase() === cat.name?.trim().toLowerCase()
                    );

                    const baseRate = Number(cat.baseFare) || 50;
                    const numSeats = Number(seatsBooked) || 1;
                    const perKmRate = rideType === 'Shared' 
                      ? (Number(cat.sharedRatePerSeatPerKm) || Number(cat.sharedRatePerKm) || 8) * numSeats
                      : (Number(cat.privateRatePerKm) || 12);
                    const fallbackFare = Math.round(baseRate + (distanceKm * perKmRate));

                    const rawFare = matchedOpt?.fare ?? matchedOpt?.privateFare ?? matchedOpt?.estimatedFare ?? matchedOpt?.sharedFare;
                    const displayedFare = (rawFare !== undefined && rawFare !== null && !isNaN(rawFare) && Number(rawFare) > 0)
                      ? Math.round(Number(rawFare))
                      : fallbackFare;

                    return (
                      <div
                        key={catId}
                        onClick={() => setSelectedCategory(cat)}
                        className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                          isSelected 
                            ? 'border-blue-600 bg-blue-50/60 shadow-md ring-2 ring-blue-200' 
                            : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-gray-900">{cat.name}</span>
                          {isSelected ? (
                            <CheckCircle2 size={16} className="text-blue-600" />
                          ) : (
                            <div className="w-4 h-4 rounded-full border border-gray-300" />
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="text-base font-black text-gray-900">
                            ₹{displayedFare}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-gray-500">
                            <span>Seats: {cat.seatCapacity || 4}</span>
                            <span>₹{(cat.privateRatePerKm || 12)}/km</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Payment Method Selector */}
            {rideType === 'Bulk' ? (
              <div>
                <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Wallet size={14} className="text-gray-500" /> Advance Payment Mode
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'payment_link', label: 'Razorpay Payment Link', desc: 'Open Razorpay page or share link with customer' },
                    { id: 'wallet', label: 'User Wallet', desc: `Deduct from wallet (Bal: ₹${user.walletBalance || 0})` }
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setBulkPaymentMode(pm.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        bulkPaymentMode === pm.id
                          ? 'border-amber-600 bg-amber-50/60 shadow-xs ring-1 ring-amber-300'
                          : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      <p className={`text-xs font-bold ${bulkPaymentMode === pm.id ? 'text-amber-900' : 'text-gray-900'}`}>
                        {pm.label}
                      </p>
                      <p className="text-[10px] text-gray-500 mt-0.5">{pm.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Wallet size={14} className="text-gray-500" /> Payment Collection Method
                </label>
                <div className={`grid gap-2.5 ${rideType === 'Rental' ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {(rideType === 'Rental'
                    ? [
                        { id: 'Cash', label: 'Cash to Driver', desc: 'Passenger pays driver' },
                        { id: 'Online', label: 'Online / Gateway', desc: 'Razorpay payment link at end' }
                      ]
                    : [
                        { id: 'Cash', label: 'Cash to Driver', desc: 'Passenger pays driver' },
                        { id: 'Wallet', label: 'User Wallet', desc: `Bal: ₹${user.walletBalance || 0}` },
                        { id: 'Online', label: 'Online / Gateway', desc: 'Prepaid' }
                      ]
                  ).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        paymentMethod === pm.id
                          ? 'border-blue-600 bg-blue-50/60 shadow-xs ring-1 ring-blue-300'
                          : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      <p className={`text-xs font-bold ${paymentMethod === pm.id ? 'text-blue-900' : 'text-gray-900'}`}>
                        {pm.label}
                      </p>
                      <p className="text-[10px] text-gray-500 mt-0.5">{pm.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-4 border-t border-gray-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft size={16} /> {rideType === 'Rental' ? 'Back to Pickup' : 'Back to Route'}
              </button>

              <button
                type="submit"
                disabled={
                  submitting ||
                  (rideType === 'Rental'
                    ? !selectedRentalPackage
                    : rideType === 'Bulk'
                    ? (bulkSelectedCars.length === 0 || Number(bulkOfferedPrice) <= 0)
                    : !selectedCategory)
                }
                className={`px-6 py-2.5 bg-gradient-to-r text-white rounded-xl text-sm font-bold shadow-md flex items-center gap-2 transition-all disabled:opacity-50 ${
                  rideType === 'Rental'
                    ? 'from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 shadow-purple-300'
                    : rideType === 'Bulk'
                    ? 'from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 shadow-amber-300'
                    : 'from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-blue-300'
                }`}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    {rideType === 'Bulk' ? 'Creating Bulk Deal...' : 'Dispatching Cab...'}
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    {rideType === 'Rental'
                      ? 'Confirm & Book Rental Now'
                      : rideType === 'Bulk'
                      ? (bulkPaymentMode === 'payment_link' ? 'Confirm & Get Payment Link' : 'Confirm & Book Bulk Now')
                      : 'Confirm & Book Ride Now'}
                  </>
                )}
              </button>
            </div>

          </form>
        )}

      </div>
    </div>
  );
};

export default AdminBookRideModal;
