import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Channel } from "../types";
import { createId, daysLabel, isValidTime, safeText, validateSlot, type ProgrammeChannel, type ProgrammeSlot } from "../tv/schedule";

const covers = [
  ["/art/posters/demo-channel.svg", "Demo channel"],
  ["/art/posters/tamil-family.svg", "Tamil family"],
  ["/art/posters/match-day.svg", "Match day"],
  ["/art/posters/science-night.svg", "Science night"],
] as const;
const weekdayOptions = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Props = {
  catalogue: Channel[];
  channels: ProgrammeChannel[];
  onSave: (channel: ProgrammeChannel) => void;
  onDelete: (id: string) => void;
};

export function ChannelEditor({ catalogue, channels, onSave, onDelete }: Props) {
  const editable = useMemo(() => channels.filter((channel) => channel.id.startsWith("user-")), [channels]);
  const [channelId, setChannelId] = useState("new");
  const selected = editable.find((channel) => channel.id === channelId) || null;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState(covers[0][0] as string);
  const [slotId, setSlotId] = useState("");
  const [title, setTitle] = useState("");
  const [mediaId, setMediaId] = useState("lab-mp4");
  const [startLocal, setStartLocal] = useState("18:00");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setName(selected?.name || "");
    setDescription(selected?.description || "Personal channel schedule");
    setCover(selected?.cover || covers[0][0]);
    setSlotId("");
    setTitle("");
    setStartLocal("18:00");
    setDurationMinutes(30);
    setWeekdays([1, 2, 3, 4, 5]);
    setError("");
    setNotice("");
  }, [channelId]);

  const selectedSlot = selected?.slots.find((slot) => slot.id === slotId) || null;
  useEffect(() => {
    if (!selectedSlot) return;
    setTitle(selectedSlot.title);
    setMediaId(selectedSlot.mediaId);
    setStartLocal(selectedSlot.startLocal);
    setDurationMinutes(selectedSlot.durationMinutes);
    setWeekdays(selectedSlot.weekdays);
  }, [slotId]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const cleanName = safeText(name, 60);
    if (!cleanName) { setError("Give your channel a name first."); return; }
    if (!catalogue.some((item) => item.id === mediaId) && !["lab-mp4", "lab-hls"].includes(mediaId)) {
      setError("Choose a local demo or a source from the catalogue."); return;
    }
    const slot: ProgrammeSlot = {
      id: selectedSlot?.id || createId("slot"),
      title: safeText(title, 100), weekdays: [...weekdays], startLocal,
      durationMinutes: Number(durationMinutes), mediaId,
    };
    const validation = validateSlot(slot, selected?.slots || [], selectedSlot?.id);
    if (validation) { setError(validation); return; }
    if (!isValidTime(startLocal)) { setError("Enter a valid start time."); return; }
    const channel: ProgrammeChannel = {
      id: selected?.id || createId("user").replace(/[^a-z0-9-]/g, "-"),
      name: cleanName,
      description: safeText(description, 180) || "A personal weekly viewing schedule.",
      cover,
      slots: selected
        ? selectedSlot
          ? selected.slots.map((item) => item.id === selectedSlot.id ? slot : item)
          : [...selected.slots, slot]
        : [slot],
    };
    onSave(channel);
    setNotice(selectedSlot ? "Programme updated." : selected ? "Programme added to your channel." : "Channel created and saved on this device.");
    setSlotId("");
    setTitle("");
    if (!selected) { setName(""); setDescription("Personal channel schedule"); setCover(covers[0][0]); }
  }

  function toggleWeekday(day: number) {
    setWeekdays((current) => current.includes(day) ? current.filter((value) => value !== day) : [...current, day].sort());
  }

  function removeChannel() {
    if (selected && window.confirm(`Delete ${selected.name} and its saved schedule?`)) {
      onDelete(selected.id);
      setChannelId("new");
    }
  }

  function removeSlot(slot: ProgrammeSlot) {
    if (!selected || !window.confirm(`Delete “${slot.title}” from ${selected.name}?`)) return;
    onSave({ ...selected, slots: selected.slots.filter((item) => item.id !== slot.id) });
    if (slotId === slot.id) setSlotId("");
  }

  return (
    <section className="channel-editor" aria-labelledby="channel-editor-title">
      <div className="editor-heading">
        <div><p className="eyebrow">DESKTOP MODE</p><h2 id="channel-editor-title">Create your own TV channel</h2>
          <p>Build a weekly viewing schedule from local demos and official catalogue links. Nothing is broadcast or hosted by AnyTV.</p></div>
        <label className="editor-channel-select">Edit channel
          <select value={channelId} onChange={(event) => setChannelId(event.target.value)}>
            <option value="new">＋ Create a new channel</option>
            {editable.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
          </select>
        </label>
      </div>
      {selected && <div className="editor-existing-slots">
        <div className="editor-subhead"><strong>Programs in {selected.name}</strong><span>{selected.slots.length} saved</span></div>
        {selected.slots.length ? selected.slots.map((slot) => <div className="editor-slot" key={slot.id}>
          <span><strong>{slot.title}</strong><small>{daysLabel(slot.weekdays)} · {slot.startLocal} · {slot.durationMinutes} min</small></span>
          <span className="editor-slot-actions"><button type="button" onClick={() => setSlotId(slot.id)}>Edit</button><button type="button" onClick={() => removeSlot(slot)}>Delete</button></span>
        </div>) : <p className="editor-empty">No programs yet. Add the first one below.</p>}
        <button className="editor-delete-channel" type="button" onClick={removeChannel}>Delete this channel</button>
      </div>}
      <form className="channel-form" onSubmit={submit}>
        <div className="editor-fields">
          <label>Channel name<input required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Weekend Watch" /></label>
          <label>Short description<input maxLength={180} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        </div>
        <fieldset className="cover-picker"><legend>Choose a cover</legend><div>
          {covers.map(([src, label]) => <label key={src} className={cover === src ? "cover-option selected" : "cover-option"}>
            <input type="radio" name="channel-cover" value={src} checked={cover === src} onChange={() => setCover(src)} />
            <img src={src} alt="" /><span>{label}</span>
          </label>)}
        </div></fieldset>
        <div className="editor-subhead"><strong>{selectedSlot ? "Edit programme" : "Add a programme"}</strong><span>Weekly repeat · Asia/Kolkata</span></div>
        <div className="editor-fields programme-fields">
          <label>Programme title<input required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Evening highlights" /></label>
          <label>Source<select value={mediaId} onChange={(event) => setMediaId(event.target.value)}>
            <option value="lab-mp4">AnyTV local 720p demo</option><option value="lab-hls">AnyTV adaptive HLS demo</option>
            <optgroup label="Official catalogue">{catalogue.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.language}</option>)}</optgroup>
          </select></label>
          <label>Start time<input type="time" required value={startLocal} onChange={(event) => setStartLocal(event.target.value)} /></label>
          <label>Viewing window (minutes)<input type="number" min={1} max={1440} value={durationMinutes} onChange={(event) => setDurationMinutes(Number(event.target.value))} /></label>
        </div>
        <fieldset className="weekday-picker"><legend>Repeat on</legend><div>{weekdayOptions.map((day, index) => <label key={day}>
          <input type="checkbox" checked={weekdays.includes(index + 1)} onChange={() => toggleWeekday(index + 1)} /><span>{day}</span>
        </label>)}</div></fieldset>
        {error && <p className="editor-message error" role="alert">{error}</p>}
        {notice && <p className="editor-message success" role="status">{notice}</p>}
        <p className="editor-help">Times repeat weekly in India Standard Time. Overlapping slots and entries that pass midnight are blocked.</p>
        <div className="editor-actions"><button className="primary-action" type="submit">{selectedSlot ? "Save programme" : selected ? "Add programme" : "Create channel and save"}</button>{selectedSlot && <button className="editor-cancel" type="button" onClick={() => setSlotId("")}>Cancel edit</button>}</div>
      </form>
    </section>
  );
}
