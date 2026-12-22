package com.kreasiapps.ytkeluarga.tv

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

class CardAdapter(
    initialVideos: List<Video>,
    private val imageLoader: ImageLoader,
    private val onFocus: (Video) -> Unit,
    private val onClick: (Video) -> Unit,
    private val gridMode: Boolean = false
) : RecyclerView.Adapter<CardAdapter.Holder>() {

    private val videos = initialVideos.toMutableList()

    fun appendMore(more: List<Video>) {
        val start = videos.size
        videos.addAll(more)
        notifyItemRangeInserted(start, more.size)
    }

    class Holder(view: View) : RecyclerView.ViewHolder(view) {
        val thumb: ImageView = view.findViewById(R.id.thumb)
        val title: TextView = view.findViewById(R.id.title)
        val meta: TextView = view.findViewById(R.id.meta)
        val duration: TextView = view.findViewById(R.id.duration)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Holder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.card_video, parent, false)
        if (gridMode) {
            val density = parent.context.resources.displayMetrics.density
            view.layoutParams = RecyclerView.LayoutParams(
                RecyclerView.LayoutParams.MATCH_PARENT,
                RecyclerView.LayoutParams.WRAP_CONTENT
            ).apply {
                val margin = (10 * density).toInt()
                setMargins(margin, margin, margin, margin)
            }
        }
        return Holder(view)
    }

    override fun getItemCount(): Int = videos.size

    override fun onBindViewHolder(holder: Holder, position: Int) {
        val video = videos[position]
        holder.title.text = video.title
        holder.meta.text = video.meta()
        holder.duration.text = video.duration
        holder.duration.visibility = if (video.duration.isBlank()) View.GONE else View.VISIBLE
        holder.itemView.contentDescription = video.title
        imageLoader.load(video.thumbnail, holder.thumb)
        holder.itemView.setOnClickListener { onClick(video) }
        holder.itemView.setOnFocusChangeListener { view, hasFocus ->
            val scale = if (hasFocus) 1.06f else 1f
            view.animate().scaleX(scale).scaleY(scale).setDuration(120).start()
            view.elevation = if (hasFocus) 12f else 0f
            if (hasFocus) onFocus(video)
        }
    }

    override fun onViewRecycled(holder: Holder) {
        holder.thumb.tag = null
        holder.thumb.setImageBitmap(null)
        super.onViewRecycled(holder)
    }
}

class RowAdapter(
    private val imageLoader: ImageLoader,
    private val onFocus: (Video) -> Unit,
    private val onClick: (Video) -> Unit,
    private val onSeeAll: (Row) -> Unit = {}
) : RecyclerView.Adapter<RowAdapter.Holder>() {

    private var rows: List<Row> = emptyList()
    private val viewPool = RecyclerView.RecycledViewPool().apply {
        setMaxRecycledViews(0, 24)
    }

    class Holder(view: View) : RecyclerView.ViewHolder(view) {
        val title: TextView = view.findViewById(R.id.rowTitle)
        val seeAll: Button = view.findViewById(R.id.seeAllButton)
        val recycler: RecyclerView = view.findViewById(R.id.rowRecycler)
    }

    fun submit(newRows: List<Row>) {
        rows = newRows
        notifyDataSetChanged()
    }

    fun rows(): List<Row> = rows

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Holder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.row_channel, parent, false)
        val holder = Holder(view)
        holder.recycler.layoutManager = LinearLayoutManager(
            parent.context, LinearLayoutManager.HORIZONTAL, false
        )
        holder.recycler.setRecycledViewPool(viewPool)
        holder.recycler.itemAnimator = null
        return holder
    }

    override fun getItemCount(): Int = rows.size

    override fun onBindViewHolder(holder: Holder, position: Int) {
        val row = rows[position]
        holder.title.text = row.title
        holder.seeAll.visibility = if (row.channelId.isBlank()) View.GONE else View.VISIBLE
        holder.seeAll.setOnClickListener { onSeeAll(row) }
        holder.recycler.adapter = CardAdapter(row.videos, imageLoader, onFocus, onClick)
    }
}
